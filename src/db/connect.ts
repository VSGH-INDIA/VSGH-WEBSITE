import { Pool, type PoolClient } from "pg";
let singleton: Pool | undefined;
export function database() {
  if (!process.env.DATABASE_URL) throw Error("Database unavailable");
  if (singleton) return singleton;
  singleton = new Pool({
    connectionString: process.env.DATABASE_URL,
    max: 4,
    connectionTimeoutMillis: 4000,
    idleTimeoutMillis: 10000,
  });
  // pg removes idle clients on disconnect. Do not log the client or connection options.
  singleton.on("error", () =>
    console.error(
      "Database connection interrupted. The pool will reconnect on demand.",
    ),
  );
  return singleton;
}
export async function transaction<T>(work: (client: PoolClient) => Promise<T>) {
  const client = await database().connect();
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
export async function audit(
  client: PoolClient,
  actor: string,
  action: string,
  entity: string,
) {
  await client.query(
    "INSERT INTO audit_events(actor,action,entity) VALUES($1,$2,$3)",
    [actor, action, entity],
  );
}
