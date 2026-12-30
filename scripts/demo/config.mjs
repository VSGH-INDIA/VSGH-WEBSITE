import { homedir } from "node:os";
import { join } from "node:path";
export const home =
  process.env.VSGH_REHEARSAL === "1" &&
  process.env.VSGH_FIXTURE_DIR?.startsWith("/tmp/vsgh22-")
    ? process.env.VSGH_FIXTURE_DIR
    : join(
        homedir(),
        "Library",
        "Application Support",
        "VSGH",
        process.env.VSGH_REHEARSAL === "1" ? "uat-22" : "owner-demo-22",
      );
export const runtime = join(home, "runtime");
export const port = process.env.VSGH_REHEARSAL === "1" ? 4240 : 4220;
export const origin = "http://127.0.0.1:" + port;
export const issuer = "https://127.0.0.1:" + (port + 2);
export const pairing = join(home, "Open VSGH.html");
export const socket = join(home, "control.sock");
export const accounts = {
  administrator: ["Leela Rao", "Owner", "administrator"],
  second: ["Daya Joseph", "Owner 2", "administrator"],
  third: ["Farah Ali", "Owner 3", "administrator"],
  cmsadmin: ["Kiran Singh", "CMS only", "administrator"],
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
export const mailUsers = {
  sales: ["Pia Thomas", "Sales only"],
  hr: ["Asha Roy", "Careers only"],
  mailadmin: ["Manu Suri", "Mail administrator"],
  applicant: ["Disha S", "Mail applicant"],
  joiner: ["Sahil V", "CMS applicant"],
  reserve: ["Neel Das", "Replacement candidate"],
};
