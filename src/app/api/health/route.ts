import { authorized } from "@/cms/worker";
import { database } from "@/db/connect";
import { configuration } from "@/lib/activation";
export async function GET(req: Request) {
  if (!authorized(req) || configuration().mode === "snapshot")
    return new Response(null, { status: 404 });
  try {
    const result = await database().query(
      `select not exists(select 1 from operations where key='isolation' and status='HOLD') and not exists(select 1 from publication_checks where refreshed_at is null) and not exists(select 1 from media where status='APPROVED' and octet_length(derivative)=0) and exists(select 1 from operations where key='worker' and updated_at>now()-interval '3 minutes') and not exists(select 1 from outbox where state in ('COMPLAINT','BOUNCED','FAILED','SUPPRESSED','RECONCILE') or ((state in ('PENDING','SENDING','DELAYED') or (state='PROVIDER_ACCEPTED' and not ($1::boolean and coalesce(provider_id,'') like 'local-%'))) and created_at<now()-interval '5 minutes')) and not exists(select 1 from suppressions) as healthy`,
      [configuration().local && process.env.LOCAL_CAPTURE === "true"],
    );
    return new Response(null, { status: result.rows[0].healthy ? 204 : 503 });
  } catch {
    return new Response(null, { status: 503 });
  }
}
