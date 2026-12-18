import { config } from 'dotenv';
config({ path: '.env.local' });
config();

import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from '../src/db/schema';
import { eq } from 'drizzle-orm';

async function main() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    console.error('ERROR: DATABASE_URL is not set in environment variables.');
    process.exit(1);
  }

  const client = postgres(connectionString, { prepare: false });
  const db = drizzle(client, { schema });

  const rawAdminEmail = process.env.ADMIN_EMAIL || 'admin@kosly.id';
  const adminEmail = rawAdminEmail.replace(/^["']|["']$/g, '').trim().toLowerCase();
  console.log(`[Admin Bootstrap] Ensuring database columns and promoting admin: ${adminEmail}`);

  try {
    // 1. Ensure user.role and accounts.plan_name columns exist
    await client`ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "role" TEXT NOT NULL DEFAULT 'user';`;
    await client`ALTER TABLE "accounts" ADD COLUMN IF NOT EXISTS "plan_name" TEXT;`;
    console.log('[Admin Bootstrap] Database schema columns verified/added successfully.');

    // 2. Find user by email
    const users = await db.select().from(schema.user).where(eq(schema.user.email, adminEmail));

    if (users.length === 0) {
      console.log(`\n[Admin Bootstrap] ⚠️ User with email "${adminEmail}" not found in database.`);
      console.log(`Instructions:`);
      console.log(`1. Run 'npm run dev'`);
      console.log(`2. Open browser at http://localhost:3000/daftar and register an account using email: ${adminEmail}`);
      console.log(`3. Re-run 'npx tsx scripts/create-admin.ts' to promote this user to Super Admin.\n`);
      await client.end();
      process.exit(0);
    }

    const targetUser = users[0];
    if (targetUser.role === 'admin') {
      console.log(`[Admin Bootstrap] Success! User "${adminEmail}" already has 'admin' role.`);
    } else {
      await db.update(schema.user).set({ role: 'admin', updatedAt: new Date() }).where(eq(schema.user.id, targetUser.id));
      console.log(`[Admin Bootstrap] Success! User "${adminEmail}" (ID: ${targetUser.id}) has been successfully promoted to Super Admin ('admin').`);
    }

    await client.end();
    process.exit(0);
  } catch (error) {
    console.error('[Admin Bootstrap] Error promoting admin:', error);
    await client.end();
    process.exit(1);
  }
}

main();
