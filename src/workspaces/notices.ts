import type { Notification } from "@/cms/enquiries";
import type { ContactEnquiry } from "@/lib/contact-validation";
import { automated, route, address } from "./registry";
import { ENQUIRY_TYPE_LABELS } from "@/content/contact-enquiry";
const escape = (s: string) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
export function notice(enquiry: ContactEnquiry | undefined, job: Notification) {
  const k = job.kind,
    ref = job.reference,
    cat = enquiry?.enquiryType || "other",
    box = route(cat),
    client = k === "RECEIPT" || (k === "TEST" && job.workspace === "enquiries");
  const replyTo = address(box);
  const category =
    cat === "network-site-survey"
      ? "site survey request"
      : cat === "network-rfq"
        ? "quotation request"
        : ENQUIRY_TYPE_LABELS[cat] || "enquiry";
  const subject =
    (k === "TEST"
      ? "Delivery check"
      : k === "SECURITY"
        ? "Owner access needs attention"
        : k === "INVITE"
          ? "You have been invited to VSGH " +
            (job.workspace === "cms" ? "CMS" : "Mail")
          : client
            ? "We received your " + category
            : k === "ASSIGNMENT"
              ? "Lead assigned"
              : k === "TICKET"
                ? "Ticket update"
                : "New " + category) +
    " · " +
    ref;
  const link =
    process.env.AUTH_URL +
    (k === "INVITE"
      ? job.workspace === "cms"
        ? "/admin/signup"
        : "/mail/signup"
      : k === "TICKET"
        ? "/admin/support?id=" + ref
        : k === "SECURITY"
          ? "/admin/access-requests"
          : box === "careers"
            ? "/mail/inbox?box=careers"
            : "/admin/enquiries?id=" + ref);
  const lines = [
    client
      ? "Thank you for contacting VSGH India. Your request has been recorded. Reply to reach " +
        box +
        " at " +
        replyTo +
        "."
      : k === "INVITE"
        ? "Use your verified identity to activate " +
          job.title +
          ". Your invitation expires in seven days."
        : k === "TEST"
          ? "Check the sender and reply address."
          : job.title?.replace(/[\r\n]/g, " ") || "Please review this update.",
    ...(k === "INTAKE" && box === "careers" && enquiry
      ? [
          "Recruitment enquiry for authorized HR staff",
          enquiry.name,
          enquiry.email,
          enquiry.message,
        ]
      : []),
    "Reference " + ref,
    job.footer || "VSGH India",
  ].join("\n");
  const button = client || k === "TEST" ? null : link;
  return {
    from:
      "VSGH India <" +
      (client ? automated.enquiries : automated.notifications) +
      ">",
    to: [job.recipient],
    replyTo,
    subject,
    text: lines + (button ? "\nSign in to review " + button : ""),
    html:
      '<div style="max-width:560px;margin:auto;font:16px/1.6 Arial;color:#12213b;border-top:4px solid #1557c0;padding:20px"><h2>' +
      escape(subject) +
      "</h2><p>" +
      escape(lines).replaceAll("\n", "<br>") +
      "</p>" +
      (button ? '<a href="' + escape(button) + '">Sign in to review</a>' : "") +
      "</div>",
  };
}
