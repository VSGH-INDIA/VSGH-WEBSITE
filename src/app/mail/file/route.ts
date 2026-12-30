import { workspace } from "@/workspaces/permissions";
import { store, log, fileOK } from "@/workspaces/mail";
export async function GET(req: Request) {
  try {
    const p = await workspace();
    if (!p) throw Error();
    const q = new URL(req.url).searchParams,
      b = q.get("box")!,
      id = q.get("id")!,
      api = await store(p, b),
      m = await api.get(id),
      f = await api.file(m, Number(q.get("i")));
    if (!fileOK(f)) throw Error();
    await log(p, b, "download", id);
    return new Response(new Uint8Array(Buffer.from(f.data, "base64")), {
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": 'attachment; filename="' + f.name + '"',
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response(null, { status: 403 });
  }
}
