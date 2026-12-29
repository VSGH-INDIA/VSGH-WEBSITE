import { workspace } from "@/workspaces/permissions";
import { mutationOriginAllowed } from "@/cms/access";
import { database } from "@/db/connect";
export async function POST(request: Request) {
  if (
    !(await mutationOriginAllowed()) ||
    Number(request.headers.get("content-length") || 0) > 4
  )
    return new Response(null, { status: 403 });
  const p = await workspace(),
    area = await request.text();
  if (
    !p ||
    !(area === "cms" ? p.cms : area === "mail" && (p.boxes.length || p.admin))
  )
    return new Response(null, { status: 403 });
  await database().query(
    "insert into mail_state values($1,$2) on conflict(principal) do update set workspace=excluded.workspace where mail_state.workspace<>excluded.workspace",
    [p.id, area],
  );
  return new Response(null, { status: 204 });
}
