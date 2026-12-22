"use server";
import { redirect } from "next/navigation";
import { identity, staff, mutationOriginAllowed } from "./access";
import { database } from "@/db/connect";
export async function preview(form: FormData) {
  const actor = await staff(),
    user = await identity();
  if (
    !actor ||
    !user ||
    !(await mutationOriginAllowed()) ||
    ["operator", "auditor"].includes(actor.role)
  )
    throw Error("Access denied");
  const {
    rows: [r],
  } = await database().query(
    "INSERT INTO previews(session_id,document_id,version) SELECT $1,id,coalesce($3::integer,draft) FROM documents WHERE path=$2 RETURNING id",
    [user.session, String(form.get("path")), form.get("version") || null],
  );
  if (!r) throw Error("Unknown page");
  redirect("/admin/preview?id=" + r.id);
}
export async function exitPreview(form: FormData) {
  const user = await identity();
  if (user && (await mutationOriginAllowed()))
    await database().query(
      "DELETE FROM previews WHERE id=$1 AND session_id=$2",
      [String(form.get("id")), user.session],
    );
  redirect("/admin/content");
}
