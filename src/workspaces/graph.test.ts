import { describe, it, expect, vi } from "vitest";
import { graphStore } from "./graph";
import { notice } from "./notices";
import { available, route } from "./registry";
import type { ContactEnquiry } from "@/lib/contact-validation";
const box = {
  id: "sales",
  name: "Sales",
  address: "sales@vsghindia.com",
  signature: "Team",
  state: "Active",
  manage: true,
  send_as: true,
  provider_id: "sales-id",
};
const entity = {
  id: "item-1",
  changeKey: "V1",
  conversationId: "C1",
  subject: "Survey",
  body: {
    contentType: "html",
    content: "<p>Plan</p><script>blocked()</script>",
  },
  from: { emailAddress: { address: "client@example.invalid" } },
  isRead: false,
  flag: { flagStatus: "notFlagged" },
  toRecipients: [{ emailAddress: { address: box.address } }],
  hasAttachments: true,
  attachments: [
    { id: "part-1", name: "brief.txt", contentType: "text/plain", size: 5 },
  ],
};
const message = {
  subject: "Re: Survey",
  recipients: ["client@example.invalid"],
  cc: [],
  bcc: [],
  body: "Confirmed",
  files: [],
};
function fixture() {
  const requests: {
    url: string;
    method: string;
    body: Record<string, unknown>;
    headers: Headers;
  }[] = [];
  const transport: typeof fetch = async (url, opts) => {
    const method = opts?.method || "GET";
    requests.push({
      url: String(url),
      method,
      body: opts?.body ? JSON.parse(String(opts.body)) : {},
      headers: new Headers(opts?.headers),
    });
    return String(url).endsWith("/send")
      ? new Response(null, { status: 202 })
      : Response.json({
          ...entity,
          unreadItemCount: 2,
          value: [entity],
          contentBytes: "SGVsbG8=",
        });
  };
  return { api: graphStore(box, "fixture", transport), requests };
}
describe("V22-09 delegated Microsoft Graph contract", () => {
  it("reads, filters, pages and downloads within the selected mailbox", async () => {
    const { api, requests } = fixture();
    const page = await api.list({
      q: "site",
      folder: "Inbox",
      unread: "1",
      page: "1",
    });
    expect(page.unread).toBe(2);
    expect(new URL(requests[0]!.url).searchParams.get("$skip")).toBe("20");
    const m = await api.get("item-1");
    expect(m.body).toBe("Plan");
    expect((await api.thread(m.thread))[0]?.id).toBe(m.id);
    expect((await api.file(m, 0)).data).toBe("SGVsbG8=");
    await api.move(m, "Archive");
    await api.move(m, "Flag");
    await api.move(m, "Read");
    expect(requests.some((r) => r.body.destinationId === "archive")).toBe(true);
    expect(
      requests.every(
        (r) =>
          r.url.startsWith(
            "https://graph.microsoft.com/v1.0/users/sales-id/",
          ) && r.headers.get("Prefer") === 'IdType="ImmutableId"',
      ),
    ).toBe(true);
  });
  it.each(["reply", "all", "forward"])(
    "creates a %s draft and sends from the team address",
    async (kind) => {
      const { api, requests } = fixture();
      await api.submit("key", message, false, await api.get("item-1"), kind);
      expect(requests[1]?.url).toContain(
        kind === "all"
          ? "createReplyAll"
          : kind === "reply"
            ? "createReply"
            : "createForward",
      );
      expect(requests[2]?.body.from).toEqual({
        emailAddress: { address: box.address },
      });
      expect(requests.at(-1)?.url.endsWith("/messages/item-1/send")).toBe(true);
    },
  );
  it("keeps a draft and does not submit it", async () => {
    const { api, requests } = fixture();
    await api.submit("key", message, true);
    expect(requests.map((r) => r.method)).toEqual(["POST"]);
  });
  it("does not blindly resend after an uncertain handoff", async () => {
    const send = vi
      .fn()
      .mockResolvedValueOnce(Response.json(entity))
      .mockRejectedValueOnce(Error("connection lost"));
    await expect(
      graphStore(box, "fixture", send).submit("x", message, false),
    ).rejects.toThrow();
    expect(send).toHaveBeenCalledTimes(2);
  });
  it("backs off on reads and does not repeat throttled writes", async () => {
    const fake = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(null, { status: 429, headers: { "retry-after": "0" } }),
      )
      .mockResolvedValueOnce(Response.json(entity))
      .mockResolvedValueOnce(new Response(null, { status: 429 }));
    const api = graphStore(box, "fixture", fake);
    expect((await api.get("item")).id).toBe(entity.id);
    await expect(api.submit("key", message, false)).rejects.toThrow();
    expect(fake).toHaveBeenCalledTimes(3);
  });
  it("honours provider denial", async () => {
    const denied = vi
      .fn()
      .mockResolvedValue(new Response(null, { status: 403 }));
    await expect(
      graphStore(box, "fixture", denied).get("item"),
    ).rejects.toThrow();
    expect(denied).toHaveBeenCalledTimes(1);
  });
});
it.each([
  ["network-site-survey", "sales"],
  ["network-rfq", "sales"],
  ["careers", "careers"],
  ["other", "info"],
  ["technical-support", "engineering"],
])("V22-10 routes %s and protects customer receipts", (category, team) => {
  expect(route(category!)).toBe(team);
  const input = { enquiryType: category } as ContactEnquiry;
  const job = {
    reference: "123",
    kind: "RECEIPT",
    recipient: "visitor@example.invalid",
    title: "private notes",
  };
  const receipt = notice(input, job);
  expect(receipt.replyTo).toBe(team + "@vsghindia.com");
  expect(receipt.from).toContain("enquiries@notify.vsghindia.com");
  expect(receipt.html + receipt.text).not.toMatch(/private notes|\/admin/);
  expect(notice(input, { ...job, kind: "INTAKE" }).from).toContain(
    "notifications@notify.vsghindia.com",
  );
});
it("V22-05 reserves company, service and operator names", () => {
  for (const id of [
    "sales",
    "info",
    "engineering",
    "careers",
    "nayak",
    "notifications",
    "enquiries",
    "notify",
    "postmaster",
    "admin",
  ])
    expect(available(id)).toBe(false);
});
