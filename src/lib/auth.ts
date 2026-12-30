import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { emailOTP } from "better-auth/plugins";
import { getDb, schema, unwrapError } from "@/db";
import { sendOtpEmail } from "./mailer";
import { eq } from "drizzle-orm";

function getEnv(key: string): string | undefined {
  return process.env[key];
}

const authSecret = getEnv("BETTER_AUTH_SECRET");
if (!authSecret && getEnv("NODE_ENV") === "production") {
  console.error("[SECURITY/ENV ERROR] BETTER_AUTH_SECRET environment variable is missing in production!");
}

export async function ensureAccountForUser(
  userId: string,
  name: string,
  email: string,
  database: ReturnType<typeof getDb>
) {
  const adminEmail = (getEnv("ADMIN_EMAIL") || "admin@kosly.id").trim().toLowerCase();
  if (!email || email.trim().toLowerCase() === adminEmail) return;

  try {
    const existing = await database
      .select()
      .from(schema.accounts)
      .where(eq(schema.accounts.ownerUserId, userId))
      .limit(1);

    if (existing.length === 0) {
      let trialDays = 7;
      try {
        const [settings] = await database.select().from(schema.adminSettings).limit(1);
        if (settings && settings.trialDays) {
          trialDays = settings.trialDays;
        }
      } catch {
        // fallback
      }
      const trialEndsAt = new Date(Date.now() + trialDays * 24 * 60 * 60 * 1000);
      const [newAccount] = await database.insert(schema.accounts).values({
        ownerUserId: userId,
        namaPemilik: name || "Pemilik Kos",
        email: email,
        noWa: "",
        planStatus: "trial",
        planName: `Trial ${trialDays} Hari`,
        trialEndsAt,
        createdAt: new Date(),
      }).returning();

      if (newAccount) {
        const existingProp = await database
          .select()
          .from(schema.properties)
          .where(eq(schema.properties.accountId, newAccount.id))
          .limit(1);

        if (existingProp.length === 0) {
          await database.insert(schema.properties).values({
            accountId: newAccount.id,
            namaKos: name ? `Kos ${name}` : "Kos Anda",
            alamat: "Alamat belum diisi",
            tanggalJatuhTempoDefault: 10,
            infoRekening: JSON.stringify({ namaBank: "", nomorRekening: "", atasNama: "" }),
          });
        }
      }
    }
  } catch (err: any) {
    console.error("[Auth] Error in ensureAccountForUser:", unwrapError(err));
  }
}

const baseURL = getEnv("BETTER_AUTH_URL") || getEnv("NEXT_PUBLIC_APP_URL") || "https://app.kosly.web.id";
const googleClientId = getEnv("GOOGLE_CLIENT_ID");
const googleClientSecret = getEnv("GOOGLE_CLIENT_SECRET");

let cachedAuth: any = null;

export function getAuth(database = getDb()) {
  if (cachedAuth) return cachedAuth;

  const authInstance = betterAuth({
    baseURL,
    secret: authSecret,
    trustedOrigins: async (request) => {
      const origins = [
        getEnv("BETTER_AUTH_URL"),
        getEnv("NEXT_PUBLIC_APP_URL"),
        "https://app.kosly.web.id",
        "http://localhost:3000",
      ].filter(Boolean) as string[];
      const origin = request?.headers.get("origin");
      const referer = request?.headers.get("referer");
      if (origin && origin.startsWith("https://app.kosly.web.id")) {
        origins.push("https://app.kosly.web.id");
      }
      if (referer) {
        try {
          const refererOrigin = new URL(referer).origin;
          if (refererOrigin === "https://app.kosly.web.id") {
            origins.push(refererOrigin);
          }
        } catch {}
      }
      return [...new Set(origins)];
    },
    advanced: {
      trustedProxyHeaders: true,
    },
    session: {
      expiresIn: 60 * 60 * 2, // 2 hours
      updateAge: 60 * 15, // 15 minutes (only refreshes active valid sessions)
      cookieCache: {
        enabled: false,
      },
    },
    plugins: [
      emailOTP({
        expiresIn: 900, // 15 minutes expiration to prevent instant expiration issues
        changeEmail: {
          enabled: true,
          verifyCurrentEmail: false,
        },
        rateLimit: {
          window: 60,
          max: 3,
        },
        async sendVerificationOTP({ email, otp, type }) {
          await sendOtpEmail({ email: email.trim().toLowerCase(), otp, type });
        },
      }),
    ],
    database: drizzleAdapter(database, {
      provider: "pg",
      schema: { ...schema },
    }),
    databaseHooks: {
      user: {
        create: {
          after: async (user) => {
            try {
              await ensureAccountForUser(user.id, user.name, user.email, database);
            } catch (err: any) {
              console.error("[Auth] Error in user.create.after database hook:", unwrapError(err));
            }
          },
        },
      },
    },
    emailAndPassword: {
      enabled: true,
    },
    emailVerification: {
      async afterEmailVerification(user, _request) {
        try {
          const database = getDb();
          const [billingAccount] = await database
            .select()
            .from(schema.accounts)
            .where(eq(schema.accounts.ownerUserId, user.id))
            .limit(1);
          if (!billingAccount) return;

          const oldEmail = (billingAccount.email || "").trim().toLowerCase();
          const newEmail = user.email.trim().toLowerCase();
          if (!oldEmail || oldEmail === newEmail) return;

          await database.transaction(async (tx) => {
            await tx
              .update(schema.accounts)
              .set({ email: newEmail })
              .where(eq(schema.accounts.id, billingAccount.id));
            await tx.insert(schema.accountSecurityAuditLogs).values({
              userId: user.id,
              action: "email_change",
              oldEmail,
              newEmail,
              metadata: {},
            });
          });

          await sendOtpEmail({
            email: oldEmail,
            otp: "",
            type: "email-change-notification",
          });
        } catch (error) {
          console.error("[Auth] Email change post-processing failed:", unwrapError(error));
        }
      },
    },
    ...(googleClientId && googleClientSecret
      ? {
          socialProviders: {
            google: {
              clientId: googleClientId,
              clientSecret: googleClientSecret,
            },
          },
        }
      : {}),
  });

  cachedAuth = authInstance;
  return cachedAuth;
}

export const auth = new Proxy({} as any, {
  get(target, prop, receiver) {
    const currentAuth = getAuth();
    const value = Reflect.get(currentAuth, prop, receiver);
    if (typeof value === 'function') {
      return value.bind(currentAuth);
    }
    return value;
  }
});
