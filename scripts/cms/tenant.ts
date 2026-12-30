import { requireWriteTarget } from "./target";
import { parseArgs } from "node:util";
import { z } from "zod";
import { audit, database, transaction } from "../../src/db/connect";
const { values } = parseArgs({
  options: {
    name: { type: "string" },
    tenant: { type: "string" },
    subject: { type: "string" },
    apply: { type: "boolean" },
  },
});
async function run() {
  if (values.apply) requireWriteTarget("tenant");
  const name = values.name?.trim(),
    subject = values.subject?.trim(),
    issuer = process.env.OIDC_ISSUER;
  if (
    !issuer?.startsWith("https://") ||
    !subject ||
    subject.length > 240 ||
    Boolean(name) === Boolean(values.tenant) ||
    (name && name.length > 150) ||
    (values.tenant && !z.uuid().safeParse(values.tenant).success)
  )
    throw Error(
      "Specify an issuer, a manager subject and either a new tenant name or an existing tenant UUID",
    );
  if (!values.apply) {
    console.log("Dry run. No customer access changed.");
    return;
  }
  await transaction(async (c) => {
    const tenant =
      values.tenant ??
      (
        await c.query("INSERT INTO tenants(name) VALUES($1) RETURNING id", [
          name,
        ])
      ).rows[0].id;
    await c.query(
      "INSERT INTO memberships(issuer,subject,tenant_id,manager) VALUES($1,$2,$3,true) ON CONFLICT(issuer,subject,tenant_id) DO UPDATE SET manager=true",
      [issuer, subject, tenant],
    );
    await audit(c, "database-operator", "assign-tenant-manager", tenant);
    console.log("Configured tenant", tenant);
  });
}
run().finally(() => process.env.DATABASE_URL && database().end());
