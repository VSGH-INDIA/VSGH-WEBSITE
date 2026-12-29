import Link from "next/link";
import { database } from "@/db/connect";
import { MailboxRefresh } from "@/workspaces/refresh";
import { People } from "@/workspaces/people";
import { notFound, redirect } from "next/navigation";
import { randomUUID } from "node:crypto";
import { workspace, localMail, permittedBox } from "@/workspaces/permissions";
import { folders, nowIndia, enabled } from "@/workspaces/registry";
import { type Letter, type Query, store, clean, log } from "@/workspaces/mail";
import { Shell, type Item } from "@/workspaces/shell";
import { Compose } from "@/workspaces/compose";
import { mailAction } from "@/workspaces/actions";
import { Paperclip, Star } from "lucide-react";
export const metadata = {
  title: "VSGH Mail",
  robots: { index: false, follow: false },
};
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ section?: string[] }>;
  searchParams: Promise<Query>;
}) {
  const path = (await params).section?.join("/") || "inbox",
    q = await searchParams;
  if (
    !enabled() ||
    !["inbox", "login", "compose", "settings", "admin"].includes(path)
  )
    notFound();
  if (path === "login")
    return (
      <main className="v22 entrance" id="main">
        <div className="panel">
          <small>VSGH INDIA · COMPANY EMAIL</small>
          <h1>VSGH Mail</h1>
          <p>Open your team inbox with your own verified company identity.</p>
          <Link
            prefetch={false}
            className="primary"
            href="/api/auth/signin?callbackUrl=%2Fmail"
          >
            Sign in to Mail
          </Link>
          <Link prefetch={false} href="/mail/signup">
            Register for Mail
          </Link>
          <Link prefetch={false} href="/admin/login">
            Looking for VSGH CMS?
          </Link>
        </div>
      </main>
    );
  const p = await workspace();
  if (!p) redirect("/mail/login");
  if (path === "admin" && !p.admin) notFound();
  if (!p.boxes.length && path === "inbox")
    redirect(p.admin ? "/mail/admin" : "/mail/signup");
  const b = q.box ? p.boxes.find((x) => x.id === q.box) : p.boxes[0];
  if (q.box && !b) notFound();
  const folder = folders.find((x) => x === q.folder) || "Inbox";
  const items: Item[] = [];
  if (p.boxes.some((x) => x.send_as))
    items.push([
      "Compose",
      "/mail/compose?box=" +
        (b?.send_as ? b.id : p.boxes.find((x) => x.send_as)!.id),
      "New message",
    ]);
  if (b)
    for (const f of folders)
      items.push([f, "/mail/inbox?box=" + b.id + "&folder=" + f, "Folders"]);
  items.push(["Settings", "/mail/settings", "Account"]);
  if (p.admin) items.push(["Mail administration", "/mail/admin", "Account"]);
  const head =
    path === "inbox"
      ? folder
      : path === "admin"
        ? "Mail administration"
        : path === "compose"
          ? "Compose"
          : "Settings";
  const wrap = (body: React.ReactNode) => (
    <Shell
      name={p.name}
      role={
        p.seat
          ? "Superadmin · SA-" + p.seat
          : p.admin
            ? "Mail administrator"
            : "Mail operator"
      }
      local={localMail()}
      mail
      other={!!p.cms}
      active={head}
      items={items}
      extra={
        b && (
          <details className="chooser">
            <summary>{b.name} mailbox</summary>
            {p.boxes.map((x) => (
              <a key={x.id} href={"/mail/inbox?box=" + x.id}>
                {x.address}
              </a>
            ))}
          </details>
        )
      }
    >
      {q.error && (
        <p className="alert" role="alert">
          {q.error}
        </p>
      )}
      {q.notice && (
        <p className="success" role="status">
          {q.notice === "saved"
            ? "Draft saved"
            : localMail()
              ? "Message captured on this Mac"
              : "Submitted to Exchange. Check Sent."}
        </p>
      )}
      {body}
    </Shell>
  );
  if (path === "settings")
    return wrap(
      <>
        <h1>Mail settings</h1>
        <form className="panel" action={mailAction}>
          <label>
            Reading pane
            <select name="reader" defaultValue={p.settings.reader}>
              <option>Right</option>
              <option>Bottom</option>
              <option>Hidden</option>
            </select>
          </label>
          <label>
            List density
            <select name="density" defaultValue={p.settings.density}>
              <option>Comfortable</option>
              <option>Compact</option>
            </select>
          </label>
          <label>
            Default workspace
            <select name="workspace" defaultValue={p.settings.workspace}>
              <option>Mail</option>
              {p.cms && <option>CMS</option>}
            </select>
          </label>
          <label>
            <input
              type="checkbox"
              name="alerts"
              defaultChecked={!!p.settings.alerts}
            />{" "}
            Show unread count in the page title
          </label>
          <button className="primary" name="action" value="Preferences">
            Save preferences
          </button>
          {q.updated && <p>Preferences saved.</p>}
        </form>
        <div className="panel">
          <h2>Mail connection</h2>
          {localMail() ? (
            "Local mail capture"
          ) : (
            <Link prefetch={false} href="/mail/connect">
              Connect Microsoft 365
            </Link>
          )}
          <p>All three superadmins have access to company mailboxes.</p>
          {p.boxes.map((x) => (
            <p key={x.id}>
              {x.address} · {x.signature} ·{" "}
              {x.send_as ? "Send As" : x.manage ? "Manage" : "Read"}
            </p>
          ))}
          <Link prefetch={false} href="/employee">
            Sessions and account recovery
          </Link>
        </div>
      </>,
    );
  if (path === "admin") return wrap(<People p={p} q={q} />);
  if (!b) notFound();
  const prefix = "/mail/inbox?box=" + b.id;
  const query = (update: Query) =>
    "/mail/inbox?" +
    new URLSearchParams(
      Object.entries({
        ...q,
        box: b.id,
        notice: "",
        error: "",
        ...update,
      }).filter(([, v]) => v && typeof v === "string") as string[][],
    );
  let api,
    source: Letter | undefined,
    list,
    thread: Letter[] = [];
  try {
    api = await store(p, b.id);
    if (q.id) {
      source = await api.get(q.id);
      await log(p, b.id, "read", source.id);
      if (path === "inbox") thread = await api.thread(source.thread);
    }
    if (path === "inbox") {
      list = await api.list(q);
      await database().query(
        "insert into mail_sync(principal,box) values($1,$2) on conflict(principal,box) do update set checked=now()",
        [p.id, b.id],
      );
    }
  } catch {
    return wrap(
      <div className="panel">
        <h1>Mailbox unavailable</h1>
        <p>
          Last successful sync ·{" "}
          {await database()
            .query(
              "select checked from mail_sync where principal=$1 and box=$2",
              [p.id, b.id],
            )
            .then((r) =>
              r.rows[0]
                ? nowIndia(r.rows[0].checked) + " IST"
                : "No sync recorded",
            )}
        </p>
        <p>
          Refresh your connection or ask a mail administrator to confirm your
          access.
        </p>
        <Link prefetch={false} href="/mail/settings">
          Connection settings
        </Link>
      </div>,
    );
  }
  const m = source;
  if (path === "compose") {
    if (!b.send_as) notFound();
    permittedBox(p, b.id, "send_as");
    const draft = m?.folder === "Drafts",
      forward = q.kind === "forward",
      replyAll = q.kind === "all",
      to =
        m && !forward
          ? draft
            ? m.recipients
            : m.sender === b.address
              ? m.recipients
              : [m.reply_to || m.sender]
          : [];
    return wrap(
      <>
        <h1>
          {draft
            ? "Edit draft"
            : m
              ? forward
                ? "Forward"
                : replyAll
                  ? "Reply all"
                  : "Reply"
              : "New message"}
        </h1>
        <Compose
          key={b.id + (m?.id || "")}
          box={b.id}
          boxes={p.boxes
            .filter((x) => x.send_as)
            .map(({ id, address }) => ({ id, address }))}
          token={randomUUID()}
          id={m?.id || ""}
          version={String(m?.version || "")}
          kind={q.kind || ""}
          to={to.join(", ")}
          cc={
            draft
              ? m.cc.join(", ")
              : m && replyAll
                ? [...new Set([...m.recipients, ...m.cc])]
                    .filter((x) => x !== b.address && !to.includes(x))
                    .join(", ")
                : ""
          }
          bcc={draft ? m.bcc.join(", ") : ""}
          subject={
            m ? (draft ? "" : forward ? "Fwd: " : "Re: ") + m.subject : ""
          }
          body={
            draft
              ? m.html
                ? clean(m.html)
                : m.body
              : "\n\n" +
                b.signature +
                (forward && m
                  ? "\n\nForwarded from " + m.sender + "\n" + m.body
                  : "")
          }
          formatted={!!(draft && m.html)}
          attached={draft ? m.files.map((x) => x.name).join(", ") : ""}
        />
      </>,
    );
  }
  const compose = (kind: string) =>
    "/mail/compose?box=" +
    b.id +
    "&id=" +
    encodeURIComponent(m!.id) +
    "&kind=" +
    kind;
  const ref =
    m && p.cms?.role === "administrator" && !["careers", "nayak"].includes(b.id)
      ? m.lead ||
        (
          await (
            await import("@/db/connect")
          )
            .database()
            .query("select lead from thread_links where box=$1 and thread=$2", [
              b.id,
              m.thread,
            ])
        ).rows[0]?.lead
      : null;
  const page = Math.max(0, Math.floor(Number(q.page) || 0));
  return wrap(
    <>
      <div className="row spread">
        <div>
          <h1>
            {b.name} · {folder}
          </h1>
          <small>
            {b.address} · {list!.unread} unread
          </small>
        </div>
        <a href={query({})}>Refresh · Synced {nowIndia(new Date())} IST</a>
        <MailboxRefresh
          enabled={!m && !q.q}
          count={p.settings.alerts ? list!.unread : 0}
        />
      </div>
      <div
        className={
          "mailgrid " + (m ? "selected " : "") + (p.settings.reader || "Right")
        }
      >
        <section className={"panel letters " + p.settings.density}>
          <form className="searchmail">
            <input type="hidden" name="box" value={b.id} />
            <input type="hidden" name="folder" value={folder} />
            <div className="row">
              <input
                type="search"
                name="q"
                aria-label="Search mail"
                placeholder="Search in this folder"
                defaultValue={q.q}
              />
              <button>Search</button>
            </div>
            <details>
              <summary>Filter messages</summary>
              <label>
                Sender
                <input name="sender" defaultValue={q.sender} />
              </label>
              <label>
                Date in IST
                <input name="day" type="date" defaultValue={q.day} />
              </label>
              {["unread", "files", "flag"].map((x) => (
                <label key={x}>
                  <input type="checkbox" name={x} defaultChecked={!!q[x]} />{" "}
                  {x === "files"
                    ? "With attachments"
                    : x === "flag"
                      ? "Starred"
                      : "Unread"}
                </label>
              ))}
              <button>Apply filters</button>{" "}
              <a href={prefix + "&folder=" + folder}>Clear</a>
            </details>
          </form>
          {list!.items.map((x) => (
            <a
              className={"letter " + (x.unread ? "unread" : "")}
              key={x.id}
              href={
                x.folder === "Drafts"
                  ? "/mail/compose?box=" +
                    b.id +
                    "&id=" +
                    encodeURIComponent(x.id)
                  : query({ id: x.id })
              }
              aria-current={x.id === m?.id ? "page" : undefined}
            >
              <small>
                {nowIndia(x.created_at)}{" "}
                {x.flagged && <Star aria-label="Starred" />}
                {x.files.length > 0 && <Paperclip aria-label="Attachments" />}
              </small>
              <b>
                {x.folder === "Sent" || x.folder === "Drafts"
                  ? x.recipients.join(", ")
                  : x.sender}
              </b>
              <strong>{x.subject || "(No subject)"}</strong>
              <span>{x.body.slice(0, 98)}</span>
            </a>
          ))}
          {!list!.items.length && (
            <p>
              No matching messages. <a href={prefix}>Open inbox</a>
            </p>
          )}
          <div className="row">
            {page > 0 && (
              <a href={query({ page: String(page - 1), id: "" })}>Previous</a>
            )}
            {list!.next && (
              <a href={query({ page: String(page + 1), id: "" })}>Next page</a>
            )}
          </div>
        </section>
        {m ? (
          <section className="panel reader">
            <a href={query({ id: "" })}>← Back to list</a>
            <h2>{m.subject}</h2>
            <div className="row">
              {b.send_as && (
                <>
                  <a className="primary" href={compose("reply")}>
                    Reply
                  </a>
                  <a href={compose("all")}>Reply all</a>
                  <a href={compose("forward")}>Forward</a>
                </>
              )}
            </div>
            {b.manage && (
              <form className="row" action={mailAction}>
                <input type="hidden" name="box" value={b.id} />
                <input type="hidden" name="id" value={m.id} />
                <input type="hidden" name="version" value={m.version} />
                {["Read", "Flag", "Archive", "Inbox", "Spam", "Trash"]
                  .filter((a) => a !== m.folder)
                  .map((a) => (
                    <button key={a} name="action" value={a}>
                      {a === "Read"
                        ? m.unread
                          ? "Mark read"
                          : "Mark unread"
                        : a === "Flag"
                          ? m.flagged
                            ? "Unstar"
                            : "Star"
                          : a === "Inbox"
                            ? "Move to Inbox"
                            : a}
                    </button>
                  ))}
                {ref ? (
                  <a href={"/admin/enquiries?id=" + ref}>Open enquiry</a>
                ) : (
                  p.cms?.role === "administrator" &&
                  m.folder === "Inbox" &&
                  !["careers", "nayak"].includes(b.id) && (
                    <details>
                      <summary>Create or link enquiry</summary>
                      <label>
                        Existing reference (blank for new)
                        <input name="reference" />
                      </label>
                      <button name="action" value="Link">
                        Link enquiry
                      </button>
                    </details>
                  )
                )}
              </form>
            )}
            {[m, ...thread.filter((x) => x.id !== m.id)].map((x) => (
              <details key={x.id} open={x.id === m.id} className="message">
                <summary>
                  {x.sender} · {nowIndia(x.created_at)} IST
                </summary>
                <small>
                  To {x.recipients.join(", ")}{" "}
                  {x.cc.length ? " · Cc " + x.cc.join(", ") : ""}
                  {x.reply_to && " · Reply to " + x.reply_to}{" "}
                  {x.handler && " · Handled by " + x.handler}
                </small>
                <pre>{x.body}</pre>
                {x.html && (
                  <details>
                    <summary>
                      Formatted message · external resources blocked
                    </summary>
                    <div
                      dir="auto"
                      dangerouslySetInnerHTML={{ __html: clean(x.html) }}
                    />
                  </details>
                )}
                {x.files.map((file, i) => (
                  <a
                    key={i}
                    href={
                      "/mail/file?box=" +
                      b.id +
                      "&id=" +
                      encodeURIComponent(x.id) +
                      "&i=" +
                      i
                    }
                  >
                    Download {file.name}
                  </a>
                ))}
              </details>
            ))}
          </section>
        ) : (
          <section className="panel empty">
            <h2>Choose a conversation</h2>
            <p>Read and reply from {b.address}.</p>
          </section>
        )}
      </div>
    </>,
  );
}
