import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema';

export function unwrapError(err: any): any {
  if (err === null || err === undefined) return err;
  if (typeof err !== 'object') return { message: String(err) };

  const extracted: any = {
    name: err.name,
    message: err.message,
    code: err.code,
    errno: err.errno,
    detail: err.detail,
    hint: err.hint,
  };

  for (const key of Object.keys(extracted)) {
    if (extracted[key] === undefined) {
      delete extracted[key];
    }
  }

  if (err instanceof AggregateError && Array.isArray(err.errors)) {
    extracted.errors = err.errors.map((e: any) => unwrapError(e));
  } else if (Array.isArray(err.errors)) {
    extracted.errors = err.errors.map((e: any) => unwrapError(e));
  }

  if (err.cause) {
    extracted.cause = unwrapError(err.cause);
  }

  return extracted;
}

export function getDbConnectionConfig() {
  let connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("DATABASE_URL must be configured for production.");
    }
    connectionString = 'postgres://postgres:postgres@localhost:5432/kosly';
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(connectionString);
  } catch {
    throw new Error("DATABASE_URL must be a valid PostgreSQL connection URL.");
  }

  if (parsedUrl.protocol !== 'postgres:' && parsedUrl.protocol !== 'postgresql:') {
    throw new Error("DATABASE_URL must use the postgres:// or postgresql:// scheme.");
  }

  const host = parsedUrl.hostname;
  const port = parsedUrl.port || '5432';
  const isLocal = host === 'localhost' || host === '127.0.0.1';
  const effectiveSsl = isLocal ? false : { rejectUnauthorized: false };

  const options = {
    prepare: false,
    fetch_types: false,
    max: 1,
    connect_timeout: 10,
    idle_timeout: 20,
    max_lifetime: 300,
    ssl: effectiveSsl,
    onnotice: (notice: any) => console.log("[DB Notice]", notice),
  };

  return {
    connectionString,
    isHyperdrive: false,
    source: 'DATABASE_URL',
    host,
    port,
    effectiveSsl,
    options,
  };
}

function createDbClient() {
  const { connectionString, source, host, port, options } = getDbConnectionConfig();

  const rawClient = postgres(connectionString, options);

  const client = new Proxy(rawClient, {
    apply(target, thisArg, argArray) {
      const result = Reflect.apply(target, thisArg, argArray);
      if (result && typeof result.catch === 'function') {
        return result.catch((err: any) => {
          console.error("[DB Query Error]", {
            error: unwrapError(err),
            connection: { source, host, port },
          });
          throw err;
        });
      }
      return result;
    }
  });

  return drizzle(client, { schema });
}

let cachedDb: ReturnType<typeof createDbClient> | null = null;

export function getDb() {
  return cachedDb || (cachedDb = createDbClient());
}

export const db = new Proxy({} as ReturnType<typeof drizzle<typeof schema>>, {
  get(target, prop, receiver) {
    const currentDb = getDb();

    const value = Reflect.get(currentDb, prop, receiver);
    if (typeof value === 'function') {
      return value.bind(currentDb);
    }
    return value;
  }
});

export { schema };
export * from './schema';
