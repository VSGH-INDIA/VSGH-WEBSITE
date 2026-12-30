import { publicRelease } from "./public-release";
import { database } from "@/db/connect";
export const companyEmail = (s?: string) =>
  !!s && /^[a-z0-9._+-]+@vsghindia\.com$/i.test(s);
export function configuration() {
  const e = process.env,
    snapshot = publicRelease();
  const local =
    !snapshot &&
    !e.VERCEL &&
    (!e.VSGH_ENV || e.VSGH_ENV === "local") &&
    !!e.DATABASE_URL &&
    /^postgres(?:ql)?:\/\/(?:[^/]*@)?(?:127\.0\.0\.1|localhost)(?::\d+)?\/[^/?]+_(?:test|v2)(?:\?|$)/.test(
      e.DATABASE_URL,
    ) &&
    (!e.AUTH_URL ||
      /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(e.AUTH_URL));
  const production =
    !snapshot &&
    e.VSGH_ENV === "production" &&
    (!e.VERCEL || e.VERCEL_ENV === "production") &&
    e.AUTH_URL === "https://vsghindia.com" &&
    !local;
  const staging =
    !snapshot &&
    e.VSGH_ENV === "staging" &&
    (!e.VERCEL || e.VERCEL_ENV === "preview") &&
    !!e.AUTH_URL &&
    e.AUTH_URL === e.STAGING_ORIGIN &&
    /^https:\/\/[a-z0-9.-]+$/.test(e.AUTH_URL) &&
    !e.AUTH_URL.endsWith("vsghindia.com") &&
    !local;
  const mode = snapshot
    ? "snapshot"
    : local
      ? "local"
      : production
        ? "production"
        : staging
          ? "staging"
          : "unconfigured";
  const address =
    (snapshot || production) &&
    e.VERCEL_ENV !== "preview" &&
    companyEmail(e.VERIFIED_PUBLIC_INBOX) &&
    e.INBOX_RECEIPT_VERIFIED === "true"
      ? e.VERIFIED_PUBLIC_INBOX
      : undefined;
  const identity = !!(
    e.AUTH_URL &&
    e.AUTH_SECRET &&
    e.AUTH_SECRET.length >= 32 &&
    e.OIDC_ISSUER?.startsWith("https://") &&
    e.OIDC_CLIENT_ID &&
    e.OIDC_CLIENT_SECRET &&
    e.DATABASE_URL &&
    (local ||
      ((staging || production) &&
        !/^https:\/\/(localhost|127\.)/.test(e.OIDC_ISSUER)))
  );
  const mail = !!(
    e.CONTACT_EMAIL_PROVIDER === "resend" &&
    e.RESEND_API_KEY &&
    e.RESEND_WEBHOOK_SECRET &&
    e.CRON_SECRET &&
    e.CRON_SECRET.length >= 32 &&
    (e.VSGH_WORKSPACES === "true"
      ? e.TRANSACTIONAL_DOMAIN_VERIFIED === "true"
      : companyEmail(e.CONTACT_FROM_EMAIL)) &&
    (production
      ? e.VSGH_WORKSPACES === "true"
        ? address === "sales@vsghindia.com"
        : address && address === e.CONTACT_TO_EMAIL
      : staging &&
        (e.VSGH_WORKSPACES === "true" ||
          e.STAGING_RECIPIENT === e.CONTACT_TO_EMAIL) &&
        e.STAGING_RECIPIENT &&
        /^[\w.+-]+@[\w.-]+\.[a-z]+$/i.test(e.STAGING_RECIPIENT) &&
        !companyEmail(e.STAGING_RECIPIENT))
  );
  const challenge =
    !!e.NEXT_PUBLIC_TURNSTILE_SITE_KEY === !!e.TURNSTILE_SECRET_KEY;
  return {
    mode,
    local,
    production,
    staging,
    address,
    identity,
    mail,
    challenge,
    portal: !snapshot && identity && e.PORTAL_ENABLED === "true",
    intake:
      !snapshot &&
      challenge &&
      (local
        ? e.INTAKE_ENABLED !== "false"
        : !!(
            identity &&
            mail &&
            e.INTAKE_ENABLED === "true" &&
            e.PRIVACY_APPROVED === "true" &&
            (e.VERCEL || e.TRUSTED_CLIENT_IP_HEADER)
          )),
  };
}
export async function intakeReady() {
  const c = configuration();
  if (!c.intake) return false;
  if (c.local) return true;
  try {
    if (process.env.VSGH_WORKSPACES === "true") {
      const readiness = await database().query(
        `select
    (select count(*)=3 from owner_seats o join principals p on p.id=o.principal join staff s using(issuer,subject) where s.active and s.role='administrator' and p.enabled and p.issuer=$1 and not o.suspended and p.last_login is not null) and
    (select count(*)=2 from service_senders where active) and
    (select count(*)=5 from mailboxes where id in ('sales','engineering','info','careers','nayak') and state='Active') and
    not exists(select 1 from owner_seats s cross join mailboxes b left join delegations g on g.principal=s.principal and g.box=b.id where not coalesce(g.manage and g.send_as and g.verified_at>now()-interval '24 hours',false) or b.state<>'Active') and
    exists(select 1 from operations where key='worker' and updated_at>now()-interval '3 minutes') and
    not exists(select 1 from operations where key='isolation' and status='HOLD') as ready`,
        [process.env.OIDC_ISSUER],
      );
      if (!readiness.rows[0].ready) return false;
    }
    return (
      (
        await database().query(
          "SELECT 1 FROM documents WHERE path IN ('/privacy','/terms') AND published IS NOT NULL",
        )
      ).rowCount === 2
    );
  } catch {
    return false;
  }
}
