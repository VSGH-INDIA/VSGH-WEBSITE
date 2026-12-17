import { isSafeInternalPath } from "@/lib/safe-url";
export type Fields =
  string | number | boolean | null | Fields[] | { [key: string]: Fields };
const locked = new Set([
  "id",
  "slug",
  "path",
  "parentPath",
  "_type",
  "kind",
  "visibility",
  "approvalStatus",
  "status",
  "lifecycle",
  "src",
  "domain",
  "variant",
  "website",
  "companyName",
  "shortName",
]);
export function validateFields(
  candidate: unknown,
  baseline: Fields,
  key = "",
): void {
  if (locked.has(key) && candidate !== baseline)
    throw Error("Controlled identifier or approval field changed.");
  if (Array.isArray(baseline)) {
    if (
      !Array.isArray(candidate) ||
      candidate.length > 120 ||
      (!baseline.length && candidate.length)
    )
      throw Error("Invalid list");
    for (let i = 0; i < candidate.length; i++)
      validateFields(candidate[i], baseline[i] ?? baseline[0]!, key);
    return;
  }
  if (baseline && typeof baseline === "object") {
    if (
      !candidate ||
      typeof candidate !== "object" ||
      Array.isArray(candidate) ||
      Object.keys(candidate).length !== Object.keys(baseline).length
    )
      throw Error("Invalid fields");
    for (const [k, v] of Object.entries(baseline)) {
      if (!Object.hasOwn(candidate, k)) throw Error("Missing field");
      validateFields((candidate as Record<string, unknown>)[k], v, k);
    }
    return;
  }
  if (
    typeof candidate !== typeof baseline ||
    (baseline === null && candidate !== null)
  )
    throw Error("Invalid field type");
  if (typeof candidate === "string") {
    if (candidate.length > 5000 || (!candidate.trim() && baseline))
      throw Error("Enter a value within the field limit.");
    if (
      (key === "href" || key.endsWith("Href")) &&
      candidate !== baseline &&
      !isSafeInternalPath(candidate)
    )
      throw Error("Use an internal link.");
  }
}
