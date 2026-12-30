import Link from "next/link";
import { identity } from "@/cms/access";
import { database } from "@/db/connect";
import { workspace } from "@/workspaces/permissions";
import { closeSessions } from "@/workspaces/access-actions";
import { nowIndia } from "@/workspaces/registry";
import "@/workspaces/workspace.css";
export default async function Employee() {
  const s = await identity(),
    p = await workspace();
  const sessions = s
    ? (
        await database().query(
          'select id,created_at,expires from sessions where "userId"=$1 and expires>now()',
          [s.id],
        )
      ).rows
    : [];
  return (
    <main id="main" className="v22 entrance">
      <section className="panel">
        <small>VSGH INDIA · EMPLOYEE ACCESS</small>
        <h1>{p?.name || "Choose a workspace"}</h1>
        {(!s || p?.cms) && <a href={s ? "/admin" : "/admin/login"}>VSGH CMS</a>}
        {(!s || p?.admin || !!p?.boxes.length) && (
          <a href={s ? "/mail" : "/mail/login"}>VSGH Mail</a>
        )}
        <Link prefetch={false} href="/admin/signup">
          Request CMS access
        </Link>
        <Link prefetch={false} href="/mail/signup">
          Request Mail access
        </Link>
        {p && p.cms && (p.admin || p.boxes.length > 0) && (
          <a
            href={
              (p.settings.workspace?.toLowerCase() || p.last) === "mail"
                ? "/mail"
                : "/admin"
            }
          >
            Resume preferred workspace
          </a>
        )}
        <h2>Account recovery</h2>
        <p>
          Use your company identity provider to recover access. Ask another
          administrator to suspend a lost device or verify your invitation.
        </p>
        {s && (
          <>
            <h2>Active sessions</h2>
            {sessions.map((r) => (
              <p key={r.id}>
                {r.id === s.session ? "This session" : "Other session"} ·{" "}
                {nowIndia(r.created_at)} IST
              </p>
            ))}
            <form action={closeSessions}>
              <button>Sign out on all devices</button>
            </form>
            <Link prefetch={false} href="/api/auth/signout">
              Sign out
            </Link>
          </>
        )}
      </section>
    </main>
  );
}
