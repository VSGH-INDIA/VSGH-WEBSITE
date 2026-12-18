// Only an explicit release setting selects the read-only website. Storage
// failures in the CMS deployment must never republish the launch snapshot.
export function publicRelease() {
  return Boolean(process.env.VSGH_PUBLIC_RELEASE_20261218);
}
