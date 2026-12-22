import { authorized, runWorker } from "@/cms/worker";
export const maxDuration = 60;
export async function GET(req: Request) {
  if (!authorized(req)) return new Response(null, { status: 404 });
  try {
    return Response.json(
      { processed: await runWorker() },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return new Response(null, { status: 503 });
  }
}
