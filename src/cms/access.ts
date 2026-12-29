import { configuration } from "@/lib/activation";
import "server-only";
import { cookies, headers } from "next/headers";
import { database } from "@/db/connect";
export type Role =
  | "administrator"
  | "editor"
  | "technical"
  | "business"
  | "publisher"
  | "operator"
  | "auditor";
export type Actor = {
  id: string;
  role: Role;
  employee?: string;
  seat?: number;
};
export function authSettings() {
  if (!configuration().identity) return null;
  const {
    AUTH_URL,
    AUTH_SECRET,
    OIDC_ISSUER,
    OIDC_CLIENT_ID,
    OIDC_CLIENT_SECRET,
  } = process.env;
  if (
    !AUTH_URL ||
    !AUTH_SECRET ||
    AUTH_SECRET.length < 32 ||
    !OIDC_ISSUER?.startsWith("https://") ||
    !OIDC_CLIENT_ID ||
    !OIDC_CLIENT_SECRET ||
    !process.env.DATABASE_URL
  )
    return null;
  const url = new URL(AUTH_URL);
  if (
    url.protocol !== "https:" &&
    !["localhost", "127.0.0.1"].includes(url.hostname)
  )
    return null;
  return {
    origin: url.origin,
    secure: url.protocol === "https:",
    issuer: OIDC_ISSUER,
    clientId: OIDC_CLIENT_ID,
    clientSecret: OIDC_CLIENT_SECRET,
    secret: AUTH_SECRET,
  };
}
export async function mutationOriginAllowed() {
  const config = authSettings();
  const h = await headers();
  return Boolean(
    config &&
    h.get("origin") === config.origin &&
    h.get("host") === new URL(config.origin).host,
  );
}
export async function identity() {
  const config = authSettings();
  if (!config) return null;
  const token = (await cookies()).get(
    (config.secure ? "__Secure-" : "") +
      (configuration().local && process.env.VSGH_OWNER_DEMO === "1"
        ? "vsgh22.session-token"
        : "authjs.session-token"),
  )?.value;
  if (!token) return null;
  const { rows } = await database().query<{
    id: string;
    subject: string;
    session: string;
    fresh: boolean;
  }>(
    `SELECT s.created_at>now()-interval '10 minutes' fresh,s.id::text session,s."userId"::text id,a."providerAccountId" subject FROM sessions s JOIN accounts a ON a."userId"=s."userId" WHERE s."sessionToken"=$1 AND s.expires>now() AND a.provider=$2`,
    [token, providerId(config.issuer)],
  );
  return rows[0] ?? null;
}
import { createHash } from "node:crypto";
export function providerId(issuer: string) {
  return (
    "vsgh-" + createHash("sha256").update(issuer).digest("hex").slice(0, 16)
  );
}
export async function staff(): Promise<Actor | null> {
  const person = await identity();
  if (!person) return null;
  const { rows } = await database().query<{
    role: Role;
    id: string;
    seat: number;
  }>(
    "SELECT a.id,a.role,s.seat FROM staff a LEFT JOIN principals p using(issuer,subject) LEFT JOIN owner_seats s ON s.principal=p.id AND NOT s.suspended WHERE a.issuer=$1 AND a.subject=$2 AND a.active AND coalesce(p.enabled,true)",
    [authSettings()!.issuer, person.subject],
  );
  return rows[0]
    ? {
        id: person.id,
        role: rows[0].role,
        employee: rows[0].id,
        seat: rows[0].seat,
      }
    : null;
}
