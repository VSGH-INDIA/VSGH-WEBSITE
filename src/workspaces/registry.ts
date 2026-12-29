export const departments = {
  info: "Info",
  sales: "Sales",
  engineering: "Engineering",
  careers: "Careers",
  nayak: "Nayak",
} as const;
export const automated = {
  notifications: "notifications@notify.vsghindia.com",
  enquiries: "enquiries@notify.vsghindia.com",
} as const;
export const address = (id: string) => id + "@vsghindia.com";
export function route(category: string) {
  if (category === "careers") return "careers";
  if (category === "technical-support") return "engineering";
  return /^(network-|structured-|fibre-|enterprise-|managed-)/.test(category)
    ? "sales"
    : "info";
}
export function available(name: string) {
  return (
    /^[a-z][a-z0-9-]{2,39}$/.test(name) &&
    !Object.hasOwn(departments, name) &&
    !Object.hasOwn(automated, name) &&
    ![
      "notify",
      "admin",
      "administrator",
      "root",
      "postmaster",
      "abuse",
      "security",
      "hostmaster",
      "webmaster",
      "support",
      "mailer-daemon",
      "noreply",
      "no-reply",
      "office365",
      "microsoft",
      "autodiscover",
    ].includes(name)
  );
}
export const enabled = () => process.env.VSGH_WORKSPACES === "true";
export const folders = [
  "Inbox",
  "Starred",
  "Drafts",
  "Sent",
  "Archive",
  "Spam",
  "Trash",
] as const;
export const nowIndia = (d: Date | string) =>
  new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  }).format(new Date(d));
