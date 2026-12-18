import "server-only";
import { createHash } from "node:crypto";
import { normalizeGlobalProgrammePartner } from "@/content/global-programme-partners";

// Pin the reconciled public projection and derivative. Neither the Sanity
// export nor private editorial fields belong in this deployment.
export function launchPartner() {
  const data = process.env.VSGH_PUBLIC_RELEASE_20261218?.trim();
  if (
    !data ||
    createHash("sha256").update(data).digest("hex") !==
      "8593d787be63fbdd6688f345d2b179163c219c204b66022b12e572e00e547ef9"
  )
    throw Error("Unrecognized public release profile");
  const { profile, logo } = JSON.parse(
    Buffer.from(data, "base64").toString("utf8"),
  );
  const partner = normalizeGlobalProgrammePartner(profile);
  if (!partner || partner.logo.src !== "/media/partner-logo")
    throw Error("Invalid public partner");
  return { partner, logo: Buffer.from(logo, "base64") };
}
