import { homedir } from "node:os";
import { join } from "node:path";
export const home = join(
  homedir(),
  "Library",
  "Application Support",
  "VSGH",
  "owner-demo-21",
);
export const runtime = join(home, "runtime");
export const origin = "http://127.0.0.1:4210";
export const issuer = "https://127.0.0.1:4212";
export const pairing = join(home, "Open VSGH.html");
export const socket = join(home, "control.sock");
export const accounts = {
  administrator: ["Leela Rao", "Owner", "administrator"],
  technical: ["Vikram Nair", "Technical reviewer", "technical"],
  business: ["Meera Shah", "Business reviewer", "business"],
  publisher: ["Ravi Menon", "Media approver & publisher", "publisher"],
  "employee-a": ["Ananya Iyer", "Network operations", "operator"],
  "employee-b": ["Kabir Sen", "Service operations", "operator"],
  editor: ["Tara Das", "Content editor", "editor"],
  auditor: ["Ishaan Ghosh", "Auditor", "auditor"],
  customer: ["Nisha Varma", "Orchid Looms · customer manager"],
  outsider: ["Amar Roy", "Prism Cartons · customer"],
};
