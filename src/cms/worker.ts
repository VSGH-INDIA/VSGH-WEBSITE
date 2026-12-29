import { database } from "@/db/connect";
import { writeFile, readFile } from "node:fs/promises";
import { join } from "node:path";
import {
  deliverContactEnquiry,
  renderNotification,
} from "@/lib/contact-enquiry";
import { configuration } from "@/lib/activation";
import { dispatch } from "./enquiries";
import { timingSafeEqual } from "node:crypto";
export function authorized(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 32) return false;
  const header = Buffer.from(req.headers.get("authorization") ?? ""),
    wanted = Buffer.from("Bearer " + secret);
  return header.length === wanted.length && timingSafeEqual(header, wanted);
}
export async function runWorker() {
  const cfg = configuration();
  if (
    !cfg.mail &&
    !(cfg.mode === "local" && process.env.LOCAL_CAPTURE === "true")
  )
    throw Error("Dispatch disabled");
  const start = Date.now();
  let processed = 0;
  for (; processed < 25 && Date.now() - start < 40000; processed++) {
    const status = await dispatch(
      cfg.local
        ? async (input, key, job) => {
            const folder = process.env.LOCAL_CAPTURE_DIRECTORY;
            if (!folder)
              throw Error("Configure a protected local capture directory");
            const file = join(folder, key + ".json");
            const message = JSON.stringify(renderNotification(input, job));
            try {
              await writeFile(file, message, { flag: "wx", mode: 0o600 });
            } catch {
              if ((await readFile(file, "utf8")) !== message)
                throw Error("Capture mismatch");
            }
            if (
              process.env.VSGH_WORKSPACES === "true" &&
              job.kind === "INTAKE"
            ) {
              const mail = JSON.parse(message);
              await database().query(
                "insert into local_letters(id,box,folder,thread,sender,recipients,subject,body,lead,reply_to) select $1,id,'Inbox',$2::uuid::text,$3,$4,$5,$6,$2::uuid,$7 from mailboxes where address=$8 on conflict(id) do nothing",
                [
                  key,
                  job.reference,
                  mail.from,
                  mail.to,
                  mail.subject,
                  mail.text,
                  input.email,
                  job.recipient,
                ],
              );
            }
            return { ok: true, id: "local-" + key };
          }
        : deliverContactEnquiry,
    );
    if (status === "EMPTY") break;
  }
  await database().query(
    "insert into operations(key,status) values('worker','OK') on conflict(key) do update set updated_at=now(),status='OK'",
  );
  return processed;
}
