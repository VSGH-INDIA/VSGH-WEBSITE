"use server";
import { workspace, permittedBox } from "./permissions";
import { mutationOriginAllowed } from "@/cms/access";
import { log, parse, store, link } from "./mail";
import { check, Feedback } from "@/cms/directory";
import { database } from "@/db/connect";
import { redirect } from "next/navigation";
import { createHash } from "node:crypto";
import { z } from "zod";
export async function mailAction(f: FormData) {
  await runAction(f);
}
export async function composeAction(f: FormData) {
  check(["Send", "Save draft"].includes(String(f.get("action"))));
  return runAction(f, true);
}
async function runAction(f: FormData, compose = false) {
  const p = await workspace();
  check(p && (await mutationOriginAllowed()));
  const val = (k: string) => String(f.get(k) || ""),
    action = val("action"),
    box = val("box"),
    id = val("id"),
    key = val("key");
  let url = "/mail/inbox?box=" + encodeURIComponent(box),
    claim = false;
  try {
    if (action === "Preferences") {
      check(
        ["Right", "Hidden", "Bottom"].includes(val("reader")) &&
          ["Compact", "Comfortable"].includes(val("density")),
      );

      await database().query("update principals set settings=$2 where id=$1", [
        p.id,
        {
          density: val("density"),
          reader: val("reader"),
          workspace: val("workspace"),
          alerts: val("alerts"),
        },
      ]);
      url = "/mail/settings?updated=1";
    } else {
      const submit = action === "Send" || action === "Save draft",
        op = submit ? "send_as" : "manage";
      const b = permittedBox(p, box, op),
        api = await store(p, box, op),
        source = id ? await api.get(id) : undefined;
      if (source)
        check(
          String(source.version) === val("version"),
          "This conversation changed. Reopen the latest message.",
        );
      if (submit) {
        const draft = action !== "Send",
          e = await parse(f, source);
        check(z.uuid().safeParse(key).success);
        const fingerprint =
          id ||
          "new:" +
            createHash("sha256")
              .update(JSON.stringify([p.id, e]))
              .digest("hex");
        check(
          draft || (e.recipients.length && e.body && e.subject),
          "Complete To, subject and message.",
        );
        check(
          (
            await database().query(
              "insert into mail_actions values($1,$2,$3,$4,'Checking',now()) on conflict do nothing",
              [key, p.id, b.id, fingerprint],
            )
          ).rowCount,
          "Already submitted. Check Sent before retrying.",
        );
        claim = true;
        const result = await api.submit(key, e, draft, source, val("kind"));
        await database().query(
          "update mail_actions set outcome=$2,target=$3 where id=$1",
          [key, draft ? "Draft" : "Submitted", result],
        );
        claim = false;
        await log(p, box, action, result);
        url +=
          "&folder=" +
          (draft ? "Drafts" : "Sent") +
          "&notice=" +
          (draft ? "saved" : "sent");
      } else if (source) {
        if (action === "Link")
          url =
            "/admin/enquiries?id=" +
            (await link(p, b, source, val("reference")));
        else {
          await api.move(source, action);
          await log(p, box, action, id);
          if (["Read", "Flag"].includes(action))
            url += "&id=" + encodeURIComponent(id) + "&folder=" + source.folder;
        }
      }
    }
  } catch (e) {
    if (claim) await log(p, box, "check outcome", key);
    if (compose)
      return {
        blocked: claim,
        message: claim
          ? "Delivery is unconfirmed. Keep this tab open. Check Sent and ask an owner to reconcile the submission before retrying."
          : e instanceof Feedback
            ? e.message
            : "Check recipients, file type, access and connection. Your edits remain in this tab.",
      };
    url +=
      "&error=" +
      encodeURIComponent(
        claim
          ? "Check Sent before retrying. Delivery is unconfirmed."
          : e instanceof Feedback
            ? e.message
            : "Check recipients, permissions and connection.",
      );
  }
  redirect(url);
}
