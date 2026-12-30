import { type Store, type Letter, type FilePart } from "./mail";
import type { Box } from "./permissions";
import { configuration } from "@/lib/activation";
import { check } from "@/cms/directory";
import { setTimeout as pause } from "node:timers/promises";
import sanitize from "sanitize-html";
type Address = { emailAddress: { address: string } };
type Entity = {
  id: string;
  conversationId: string;
  changeKey: string;
  subject: string;
  from: Address;
  toRecipients: Address[];
  ccRecipients: Address[];
  bccRecipients: Address[];
  replyTo: Address[];
  bodyPreview: string;
  body?: { content: string; contentType: string };
  flag?: { flagStatus: string };
  isRead: boolean;
  isDraft: boolean;
  receivedDateTime: string;
  attachments?: {
    id: string;
    name: string;
    contentType: string;
    size: number;
  }[];
  hasAttachments: boolean;
};
const ids: Record<string, string> = {
  Inbox: "inbox",
  Sent: "sentitems",
  Drafts: "drafts",
  Archive: "archive",
  Spam: "junkemail",
  Trash: "deleteditems",
};
const toAddress = (s: string) => ({ emailAddress: { address: s } });
const addresses = (a: Address[] = []) => a.map((r) => r.emailAddress.address);
const quote = (s: string) => "'" + s.replaceAll("'", "''") + "'";
const safe = (s: string) => {
  check(/^[a-zA-Z0-9_+=-]{1,900}$/.test(s));
  return encodeURIComponent(s);
};
export function graphStore(
  b: Box,
  token: string,
  transport: typeof fetch = fetch,
): Store {
  check(b.provider_id && token);
  const root = "https://graph.microsoft.com/v1.0/users/" + safe(b.provider_id);
  async function call<T>(
    path: string,
    method = "GET",
    data?: unknown,
    version?: string,
  ): Promise<T> {
    for (let n = 0; n < 3; n++) {
      const res = await transport(root + path, {
        method,
        headers: {
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
          Prefer: 'IdType="ImmutableId"',
          ...(version ? { "If-Match": 'W/"' + version + '"' } : {}),
        },
        body: data ? JSON.stringify(data) : undefined,
        signal: AbortSignal.timeout(12000),
        redirect: "error",
        cache: "no-store",
      });
      if (method === "GET" && [429, 503].includes(res.status) && n < 2) {
        const seconds = Number(res.headers.get("retry-after") || 2 ** n);
        if (seconds > 5) break;
        await pause(seconds * 1000);
        continue;
      }
      check(
        res.ok,
        "Microsoft 365 could not complete the request. Check your connection.",
      );
      return [202, 204].includes(res.status)
        ? (undefined as T)
        : ((await res.json()) as T);
    }
    throw Error("Mailbox throttled");
  }
  const message = (m: Entity, folder = "Inbox"): Letter => ({
    box: b.id,
    id: m.id,
    thread: m.conversationId,
    folder: m.isDraft ? "Drafts" : folder,
    version: m.changeKey,
    sender: m.from?.emailAddress.address || b.address,
    recipients: addresses(m.toRecipients),
    cc: addresses(m.ccRecipients),
    bcc: addresses(m.bccRecipients),
    reply_to: addresses(m.replyTo)[0],
    body: m.body
      ? sanitize(m.body.content, { allowedTags: [], allowedAttributes: {} })
      : m.bodyPreview,
    html:
      m.body?.contentType.toLowerCase() === "html" ? m.body.content : undefined,
    subject: m.subject || "",
    created_at: m.receivedDateTime,
    unread: !m.isRead,
    flagged: m.flag?.flagStatus === "flagged",
    files:
      m.attachments?.map((f) => ({
        id: f.id,
        name: f.name,
        type: f.contentType,
        data: "",
      })) ||
      (m.hasAttachments
        ? [{ name: "View attachments", type: "", data: "" }]
        : []),
  });
  const expand = "?$expand=attachments($select=id,name,contentType,size)";
  const msg = (id: string) => "/messages/" + safe(id);
  return {
    async list(q) {
      const filters: string[] = [];
      if (q.folder === "Starred" || q.flag)
        filters.push("flag/flagStatus eq 'flagged'");
      if (q.unread) filters.push("isRead eq false");
      if (q.files) filters.push("hasAttachments eq true");
      if (q.sender)
        filters.push("from/emailAddress/address eq " + quote(q.sender));
      if (q.q)
        filters.push(
          "(contains(subject," +
            quote(q.q) +
            ") or contains(body/content," +
            quote(q.q) +
            "))",
        );
      if (q.day) {
        const start = new Date(q.day + "T00:00:00+05:30");
        filters.unshift(
          "receivedDateTime ge " +
            start.toISOString() +
            " and receivedDateTime lt " +
            new Date(start.getTime() + 86400000).toISOString(),
        );
      }
      const params = new URLSearchParams({
        $top: "21",
        $skip: String(
          Math.max(0, Math.min(5000, Math.floor(Number(q.page) || 0))) * 20,
        ),
        $orderby: "receivedDateTime desc",
        $filter: ["receivedDateTime ge 1970-01-01T00:00:00Z", ...filters].join(
          " and ",
        ),
        $select:
          "id,conversationId,changeKey,subject,from,toRecipients,ccRecipients,replyTo,bodyPreview,flag,isRead,isDraft,receivedDateTime,hasAttachments",
      });
      const path =
        q.folder === "Starred"
          ? ""
          : "/mailFolders/" + (ids[q.folder || "Inbox"] || "inbox");
      const res = await call<{ value: Entity[]; "@odata.nextLink"?: string }>(
        path + "/messages?" + params,
      );
      const info = await call<{ unreadItemCount: number }>(
        "/mailFolders/inbox?$select=unreadItemCount",
      );
      return {
        items: res.value.slice(0, 20).map((x) => message(x, q.folder)),
        next: !!res["@odata.nextLink"] || res.value.length > 20,
        unread: info.unreadItemCount,
      };
    },
    async get(id) {
      return message(await call<Entity>(msg(id) + expand));
    },
    async thread(id) {
      const r = await call<{ value: Entity[] }>(
        "/messages" +
          expand +
          "&$top=50&$filter=" +
          encodeURIComponent("conversationId eq " + quote(id)),
      );
      return r.value.filter((x) => !x.isDraft).map((x) => message(x));
    },
    async move(m, a) {
      if (["Read", "Flag"].includes(a))
        await call(
          msg(m.id),
          "PATCH",
          a === "Read"
            ? { isRead: m.unread }
            : { flag: { flagStatus: m.flagged ? "notFlagged" : "flagged" } },
          m.version,
        );
      else {
        check(["Archive", "Spam", "Trash", "Inbox"].includes(a));
        await call(
          msg(m.id) + "/move",
          "POST",
          { destinationId: ids[a] },
          m.version,
        );
      }
    },
    async file(m, i) {
      const file = m.files[i];
      check(
        file?.id && file.type === "text/plain" && file.name.endsWith(".txt"),
      );
      const f = await call<{ contentBytes: string }>(
        msg(m.id) + "/attachments/" + safe(file.id),
      );
      return { ...file, data: f.contentBytes };
    },
    async submit(key, e, draft, source, kind) {
      if (!draft && configuration().staging)
        check(
          [...e.recipients, ...e.cc, ...e.bcc].every(
            (v) => v === process.env.STAGING_RECIPIENT,
          ),
          "Use only the approved staging recipient.",
        );
      const content = {
        from: toAddress(b.address),
        subject: e.subject,
        body: {
          contentType: e.html ? "HTML" : "Text",
          content: e.html || e.body,
        },
        toRecipients: e.recipients.map(toAddress),
        ccRecipients: e.cc.map(toAddress),
        bccRecipients: e.bcc.map(toAddress),
      };
      const editing = source?.folder === "Drafts";
      const d = editing
        ? source
        : source
          ? await call<Entity>(
              msg(source.id) +
                "/" +
                (kind === "all"
                  ? "createReplyAll"
                  : kind === "forward"
                    ? "createForward"
                    : "createReply"),
              "POST",
              {},
              source.version,
            )
          : await call<Entity>("/messages", "POST", {
              ...content,
              internetMessageHeaders: [
                { name: "x-vsgh-reference", value: key },
              ],
            });
      const path = msg(d.id);
      if (source)
        await call(
          path,
          "PATCH",
          content,
          editing ? source.version : undefined,
        );
      if (editing)
        for (const f of source.files)
          if (f.id && !e.files.some((x) => x.id === f.id))
            await call(path + "/attachments/" + safe(f.id), "DELETE");
      for (const f of e.files.filter((x: FilePart) => !x.id))
        await call(path + "/attachments", "POST", {
          "@odata.type": "#microsoft.graph.fileAttachment",
          name: f.name,
          contentType: f.type,
          contentBytes: f.data,
        });
      if (!draft) await call(path + "/send", "POST");
      return d.id;
    },
  };
}
