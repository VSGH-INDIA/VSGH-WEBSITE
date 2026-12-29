import { workspace } from "./permissions";
import { requestAccess } from "./access-actions";
import { authSettings } from "@/cms/access";
import { database } from "@/db/connect";
import { enabled, nowIndia } from "./registry";
import { notFound } from "next/navigation";
import "./workspace.css";
export async function Signup({
  mail,
  q,
}: {
  mail: boolean;
  q: Record<string, string>;
}) {
  if (!enabled() || !authSettings()) notFound();
  const p = await workspace(),
    area = mail ? "mail" : "cms",
    path = mail ? "/mail" : "/admin";
  const requests = p
    ? (
        await database().query(
          "select * from access_requests where issuer=$1 and email=$2 and workspace=$3 order by created_at desc limit 5",
          [authSettings()!.issuer, p.email, area],
        )
      ).rows
    : [];
  return (
    <main id="main" className="v22 entrance">
      <section className="panel">
        <small>
          VSGH INDIA / {mail ? "COMPANY EMAIL" : "WEBSITE OPERATIONS"}
        </small>
        <h1>Join VSGH {mail ? "Mail" : "CMS"}</h1>
        <p>
          Already invited? Confirm your existing identity and complete MFA. The
          three designated owners have access to all company mailboxes.
        </p>
        <a
          className="primary"
          href={
            "/api/auth/signin?callbackUrl=" +
            encodeURIComponent(path + "/signup")
          }
        >
          Activate my invitation
        </a>
        {q.invalid && (
          <p role="alert">
            Check the details and use a non-reserved company name.
          </p>
        )}
        {q.verify && (
          <p className="success">
            Verify with your existing account using the button above. An
            administrator reviews verified requests.
          </p>
        )}
        {requests.map((r) => (
          <article key={r.id}>
            <h2>
              {r.expires < new Date() && r.state !== "Active"
                ? "Expired"
                : r.state}
            </h2>
            <p>
              Requested · {r.responsibility}
              <br />
              Approved · {r.approved || "Awaiting review"}
            </p>
            <small>{nowIndia(r.created_at)} IST</small>
            <p>
              {r.state === "Invited" ? (
                "Complete MFA above."
              ) : r.state === "Pending" ? (
                "Waiting for an administrator."
              ) : r.state === "Active" ? (
                <a href={path}>Open workspace</a>
              ) : r.state === "Provisioning" ? (
                "Waiting for provider confirmation."
              ) : (
                "Contact your administrator or request access again."
              )}
            </p>
          </article>
        ))}
        <h2>Request access</h2>
        <form action={requestAccess}>
          <input type="hidden" name="area" value={area} />
          <label>
            Full name
            <input required name="name" defaultValue={p?.name} />
          </label>
          <label>
            Existing sign-in email
            <input type="email" required name="email" defaultValue={p?.email} />
          </label>
          <label>
            Department
            <input name="department" required />
          </label>
          {mail && (
            <>
              <label>
                Request type
                <select name="type">
                  <option>Join a team inbox</option>
                  <option>Request my company email</option>
                </select>
              </label>
              <label>
                Proposed address, if needed · before @vsghindia.com
                <input name="proposed" />
              </label>
            </>
          )}
          <label>
            {mail
              ? "Team inbox and business reason"
              : "Required responsibility"}
            <textarea required name="reason" maxLength={240} />
          </label>
          <button className="primary">Request access</button>
        </form>
        <a href={path + "/login"}>Return to sign-in</a>
        <a href={mail ? "/admin/signup" : "/mail/signup"}>
          Looking for {mail ? "CMS" : "company mail"}?
        </a>
      </section>
    </main>
  );
}
