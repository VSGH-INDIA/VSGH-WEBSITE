// Initial access and emergency revocation require an operator with database access.
import { parseArgs } from "node:util";
import { audit, database, transaction } from "../../src/db/connect";
const { values } = parseArgs({
  options: {
    subject: { type: "string" },
    role: { type: "string" },
    apply: { type: "boolean" },
    revoke: { type: "boolean" },
  },
});
async function run() {
  const issuer = process.env.OIDC_ISSUER,
    sub = values.subject,
    role = values.role;
  if (
    !issuer?.startsWith("https://") ||
    !sub?.trim() ||
    !role ||
    ![
      "administrator",
      "editor",
      "technical",
      "business",
      "publisher",
      "operator",
      "auditor",
    ].includes(role)
  )
    throw Error(
      "Configure OIDC_ISSUER and supply an approved subject and role",
    );
  if (!values.apply) {
    console.log("Dry run. No access changed.");
    return;
  }
  await transaction(async (c) => {
    await c.query(
      "INSERT INTO staff(issuer,subject,role,active) VALUES($1,$2,$3,$4) ON CONFLICT(issuer,subject) DO UPDATE SET active=excluded.active,role=excluded.role,updated_at=now()",
      [issuer, sub, role, !values.revoke],
    );
    await c.query(
      'DELETE FROM sessions WHERE "userId" IN (SELECT "userId" FROM accounts WHERE "providerAccountId"=$1)',
      [sub],
    );
    await audit(
      c,
      "database-operator",
      values.revoke ? "revoke" : "assign-" + role,
      sub,
    );
  });
  console.log("Staff access updated; prior sessions revoked.");
}
run().finally(() => process.env.DATABASE_URL && database().end());
