import { database, transaction, audit } from "@/db/connect";
import { localMail, permittedBox, type Person, type Box } from "./permissions";
import { folders } from "./registry";
import { randomUUID } from "node:crypto";
import sanitize from "sanitize-html";
import { z } from "zod";
import { check } from "@/cms/directory";
export type FilePart = {
  name: string;
  type: string;
  data: string;
  id?: string;
};
export type Letter = {
  id: string;
  box: string;
  thread: string;
  folder: string;
  sender: string;
  recipients: string[];
  cc: string[];
  bcc: string[];
  subject: string;
  body: string;
  html?: string;
  unread: boolean;
  flagged: boolean;
  created_at: string;
  version: string;
  files: FilePart[];
  reply_to?: string;
  lead?: string;
  parent?: string;
  parent_version?: number;
  handler?: string;
};
export type Query = Record<string, string | undefined>;
export type Envelope = Pick<
  Letter,
  "recipients" | "cc" | "bcc" | "subject" | "body" | "files" | "html"
>;
export interface Store {
  list(q: Query): Promise<{ items: Letter[]; next: boolean; unread: number }>;
  get(id: string): Promise<Letter>;
  thread(id: string): Promise<Letter[]>;
  move(m: Letter, action: string): Promise<void>;
  submit(
    id: string,
    e: Envelope,
    draft: boolean,
    source?: Letter,
    kind?: string,
  ): Promise<string>;
  file(m: Letter, i: number): Promise<FilePart>;
}
export function clean(s: string) {
  return sanitize(s, {
    allowedTags: [
      "b",
      "strong",
      "i",
      "em",
      "br",
      "p",
      "ol",
      "ul",
      "li",
      "blockquote",
      "pre",
      "code",
      "h2",
      "h3",
      "div",
      "span",
      "table",
      "tbody",
      "tr",
      "td",
      "th",
    ],
    allowedAttributes: {},
    transformTags: {
      a: (_, a) => ({
        tagName: "span",
        attribs: {},
        text: a.href ? " [" + a.href + "] " : "",
      }),
    },
  });
}
export const fileOK = (f: FilePart) =>
  f.type === "text/plain" &&
  /^[\w .()-]{1,100}\.txt$/i.test(f.name) &&
  Buffer.from(f.data, "base64").length <= 500000 &&
  !Buffer.from(f.data, "base64").includes(0);
export async function parse(f: FormData, previous?: Letter) {
  const addresses = (k: string) =>
    z
      .array(z.email().max(254))
      .max(20)
      .parse(
        String(f.get(k) || "")
          .split(/[,;]/)
          .map((s) => s.trim())
          .filter(Boolean),
      );
  const body = String(f.get("body") || "").trim(),
    subject = String(f.get("subject") || "").trim(),
    files: FilePart[] = [];
  check(
    !/[\r\n]/.test(subject) && subject.length <= 200 && body.length < 50000,
    "Check subject or message length.",
  );
  if (previous?.folder === "Drafts" && !f.has("remove"))
    files.push(...previous.files);
  for (const file of f.getAll("file"))
    if (typeof file !== "string" && file.size) {
      const part = {
        name: file.name,
        type: file.type,
        data: Buffer.from(await file.arrayBuffer()).toString("base64"),
      };
      check(fileOK(part), "Use a plain text .txt file under 500 KB.");
      files.push(part);
    }
  check(files.length <= 4, "Choose up to four files.");
  return {
    subject,
    body,
    html: f.has("formatted") ? clean(body) : undefined,
    files,
    recipients: addresses("to"),
    cc: addresses("cc"),
    bcc: addresses("bcc"),
  };
}
export function localStore(p: Person, b: Box): Store {
  if (!localMail()) throw Error("Local transport is disabled");
  const db = database(),
    base =
      "select l.*,p.name handler from local_letters l left join principals p on p.id=l.actor where l.box=$1";
  return {
    async list(q) {
      const folder = folders.find((x) => x === q.folder) || "Inbox",
        offset =
          Math.max(0, Math.min(5000, Math.floor(Number(q.page) || 0))) * 20;
      const items = (
        await db.query<Letter>(
          base +
            ` and (case when $2='Starred' then flagged and folder not in ('Trash','Spam') else folder=$2 end)
 and concat_ws(' ',sender,l.subject,body) ilike $3 and sender ilike $4 and (not $5 or unread) and (not $6 or jsonb_array_length(files)>0) and (not $7 or flagged) and ($8::date is null or (created_at at time zone 'Asia/Kolkata')::date=$8) order by created_at desc limit 21 offset $9`,
          [
            b.id,
            folder,
            "%" + (q.q || "") + "%",
            "%" + (q.sender || "") + "%",
            !!q.unread,
            !!q.files,
            !!q.flag,
            q.day || null,
            offset,
          ],
        )
      ).rows;
      return {
        items: items.slice(0, 20),
        next: items.length > 20,
        unread: Number(
          (
            await db.query(
              "select count(*) from local_letters where box=$1 and folder='Inbox' and unread",
              [b.id],
            )
          ).rows[0].count,
        ),
      };
    },
    async get(id) {
      const m = (await db.query<Letter>(base + " and l.id=$2", [b.id, id]))
        .rows[0];
      check(m, "Message unavailable.");
      return m;
    },
    async thread(id) {
      return (
        await db.query<Letter>(
          base +
            " and thread=$2 and folder<>'Drafts' order by created_at desc limit 50",
          [b.id, id],
        )
      ).rows;
    },
    async move(m, a) {
      check(
        ([
          "Flag",
          "Read",
          ...folders.filter((x) =>
            ["Archive", "Inbox", "Trash", "Spam"].includes(x),
          ),
        ].includes(a) &&
          m.folder !== "Drafts") ||
          a === "Trash",
      );
      const r = await db.query(
        "update local_letters set flagged=case when $1='Flag' then not flagged else flagged end,unread=case when $1='Read' then not unread else unread end,folder=case when $1 in ('Read','Flag') then folder else $1 end,version=version+1 where id=$2 and box=$3 and version=$4",
        [a, m.id, b.id, m.version],
      );
      check(r.rowCount, "Message changed. Refresh.");
    },
    async submit(id, e, draft, source, kind) {
      return transaction(async (c) => {
        const editing = source?.folder === "Drafts",
          target = editing ? source.id : id;
        if (source) {
          const changed = await c.query(
            "update local_letters set version=version+1 where box=$1 and id=$2 and version=$3",
            [b.id, source.id, source.version],
          );
          check(
            changed.rowCount,
            "This conversation changed. Refresh before sending.",
          );
          if (editing)
            await c.query(
              "delete from local_letters where id=$1 and folder='Drafts'",
              [source.id],
            );
        }
        const parent = editing ? source.parent : source?.id;
        if (editing && !draft && parent)
          check(
            (
              await c.query(
                "update local_letters set version=version+1 where id=$1 and box=$2 and version=$3",
                [parent, b.id, source.parent_version],
              )
            ).rowCount,
            "The original conversation changed.",
          );
        await c.query(
          "insert into local_letters(id,box,folder,thread,sender,recipients,cc,bcc,subject,body,html,unread,files,actor,parent,lead) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,false,$12,$13,$14,$15)",
          [
            target,
            b.id,
            draft ? "Drafts" : "Sent",
            kind === "forward" ? id : source?.thread || id,
            b.address,
            e.recipients,
            e.cc,
            e.bcc,
            e.subject,
            e.body,
            e.html,
            JSON.stringify(e.files),
            p.id,
            parent,
            source?.lead,
          ],
        );
        if (draft)
          await c.query(
            "update local_letters set version=$2,parent_version=$3 where id=$1",
            [
              target,
              editing ? Number(source.version) + 1 : 1,
              editing
                ? source.parent_version
                : source
                  ? Number(source.version) + 1
                  : null,
            ],
          );
        if (!draft)
          for (const recipient of new Set(
            [...e.recipients, ...e.bcc, ...e.cc].map((x) => x.toLowerCase()),
          )) {
            await c.query(
              "insert into local_delivery(message_id,recipient,sender,subject,body,thread) select id,$2,sender,subject,body,thread from local_letters where id=$1",
              [target, recipient],
            );
            await c.query(
              "insert into local_letters(box,folder,thread,sender,recipients,cc,subject,body,html,files) select m.id,'Inbox',l.thread,l.sender,l.recipients,l.cc,l.subject,l.body,l.html,l.files from local_letters l join mailboxes m on m.address=$2 and m.state='Active' where l.id=$1",
              [target, recipient],
            );
          }
        return target;
      });
    },
    async file(m, i) {
      const part = m.files[i];
      check(part && fileOK(part));
      return part;
    },
  };
}
export async function store(
  p: Person,
  box: string,
  op: "read" | "manage" | "send_as" = "read",
) {
  const b = permittedBox(p, box, op);
  if (localMail()) return localStore(p, b);
  const { graphToken } = await import("./graph-auth");
  const { graphStore } = await import("./graph");
  return graphStore(b, await graphToken(p));
}
export async function log(p: Person, box: string, action: string, id: string) {
  await transaction((c) =>
    audit(c, p.id, "mail " + action, box + " · " + id.slice(0, 180)),
  );
}
export async function link(p: Person, b: Box, m: Letter, existing: string) {
  check(
    p.cms?.role === "administrator" &&
      !["careers", "nayak"].includes(b.id) &&
      m.folder === "Inbox" &&
      !m.lead &&
      z.email().safeParse(m.sender).success,
  );
  return transaction(async (c) => {
    const key = b.id + ":" + m.thread;
    await c.query("select pg_advisory_xact_lock(hashtextextended($1,78))", [
      key,
    ]);
    const old = (
      await c.query(
        "select lead from thread_links where box=$1 and thread=$2",
        [b.id, m.thread],
      )
    ).rows[0];
    if (old) return old.lead;
    const id = existing || randomUUID();
    if (existing)
      check(
        (
          await c.query(
            "select id from enquiries where id=$1 and category<>'careers' and lower(details->>'email')=lower($2)",
            [id, m.sender],
          )
        ).rowCount,
        "Use a reference with the same sender.",
      );
    else
      await c.query(
        "insert into enquiries(id,request_key,hash,category,details,notice) values($1,$1,'manual','other',$2,'Direct correspondence')",
        [
          id,
          {
            name: m.sender,
            email: m.sender,
            organization: "Direct mail",
            message:
              "Correspondence linked from " +
              b.name +
              " · " +
              m.subject.slice(0, 140),
          },
        ],
      );
    await c.query("insert into thread_links values($1,$2,$3)", [
      b.id,
      m.thread,
      id,
    ]);
    await audit(c, p.id, "linked correspondence", id);
    return id;
  });
}
