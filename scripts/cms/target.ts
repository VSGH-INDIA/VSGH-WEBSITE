import { createHash } from "node:crypto";
import { configuration } from "../../src/lib/activation";

export function requireWriteTarget(operation: string) {
  const raw = process.env.DATABASE_URL;
  if (!raw) throw Error("Select a database before " + operation);
  const url = new URL(raw),
    cfg = configuration();
  const target = createHash("sha256")
    .update(url.host + url.pathname)
    .digest("hex")
    .slice(0, 16);
  console.log("Database target", cfg.mode, target, operation);
  if (cfg.local) return;
  if (
    (!cfg.staging && !cfg.production) ||
    process.env.CMS_WRITE_TARGET !== cfg.mode + ":" + target ||
    process.env.VSGH_SYNTHETIC_PARTNER ||
    process.env.LOCAL_CAPTURE
  )
    throw Error(
      "Select the confirmed environment and CMS_WRITE_TARGET before hosted writes.",
    );
  if (
    operation === "restore" &&
    (!cfg.staging || process.env.ISOLATED_RESTORE !== "true")
  )
    throw Error("Use a separate isolated staging restore target");
}
