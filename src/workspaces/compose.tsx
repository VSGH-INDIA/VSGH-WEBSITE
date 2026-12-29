"use client";
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { composeAction } from "./actions";
export function Compose({
  box,
  boxes,
  id,
  version,
  kind,
  token,
  to,
  cc,
  bcc,
  subject,
  body,
  formatted,
  attached,
}: {
  box: string;
  boxes: { id: string; address: string }[];
  id: string;
  version: string;
  kind: string;
  token: string;
  to: string;
  cc: string;
  bcc: string;
  subject: string;
  body: string;
  formatted: boolean;
  attached: string;
}) {
  const router = useRouter();
  const [dirty, change] = useState(false),
    [busy, start] = useTransition(),
    [problem, report] = useState<{ blocked: boolean; message: string }>();
  useEffect(() => {
    if (!dirty || busy) return;
    const guard = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, [dirty, busy]);
  return (
    <form
      className="panel compose"
      onChange={() => change(true)}
      onSubmit={(event) => {
        event.preventDefault();
        if (busy || problem?.blocked) return;
        const data = new FormData(
          event.currentTarget,
          event.nativeEvent.submitter,
        );
        start(async () => {
          try {
            report(await composeAction(data));
          } catch {
            report({
              blocked: true,
              message:
                "Connection interrupted. Check Drafts and Sent in a separate tab before retrying.",
            });
          }
        });
      }}
    >
      <input type="hidden" name="key" value={token} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="version" value={version} />
      <input type="hidden" name="kind" value={kind} />
      <label>
        From
        <select
          name="box"
          value={box}
          onChange={(e) => {
            if (
              !dirty ||
              confirm(
                "Discard these changes and start from a different mailbox?",
              )
            ) {
              change(false);
              router.push("/mail/compose?box=" + e.target.value);
            }
          }}
        >
          {boxes
            .filter((x) => !id || x.id === box)
            .map((x) => (
              <option key={x.id} value={x.id}>
                {x.address}
              </option>
            ))}
        </select>
      </label>
      <label>
        To
        <input
          name="to"
          defaultValue={to}
          placeholder="Separate addresses with commas"
        />
      </label>
      <div className="duo">
        <label>
          Cc
          <input name="cc" defaultValue={cc} />
        </label>
        <label>
          Bcc
          <input name="bcc" defaultValue={bcc} />
        </label>
      </div>
      <label>
        Subject
        <input name="subject" maxLength={200} defaultValue={subject} />
      </label>
      <label>
        Message
        <textarea rows={10} name="body" defaultValue={body} />
      </label>
      <label>
        <input type="checkbox" name="formatted" defaultChecked={formatted} />{" "}
        Format with HTML (bold, emphasis, lists and paragraphs)
      </label>
      {attached && (
        <label>
          <input type="checkbox" name="remove" /> Remove previous attachments ·{" "}
          {attached}
        </label>
      )}
      <label>
        Attach plain text files · 500 KB each
        <input type="file" multiple name="file" accept=".txt" />
      </label>
      {problem && (
        <p role="alert" className="alert">
          {problem.message}{" "}
          <a
            href={"/mail/inbox?box=" + box + "&folder=Sent"}
            target="_blank"
            rel="noopener"
          >
            Open Sent separately
          </a>
        </p>
      )}
      <div className="row">
        <button
          disabled={busy || problem?.blocked}
          className="primary"
          name="action"
          value="Send"
        >
          Send
        </button>
        <button
          disabled={busy || problem?.blocked}
          name="action"
          value="Save draft"
        >
          Save draft
        </button>
        <a href={"/mail/inbox?box=" + box}>Cancel</a>
        <span role="status">
          {busy ? "Saving…" : dirty ? "Unsaved changes" : ""}
        </span>
      </div>
    </form>
  );
}
