import Link from "next/link";
import { database } from "@/db/connect";
import type { Actor } from "@/cms/access";
import {
  Inbox,
  FileCheck2,
  CalendarClock,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { nowIndia } from "./registry";
const iso = (d: Date) => d.toISOString().slice(0, 10);
const valid = (v?: string) =>
  v &&
  /^20\d\d-\d\d-\d\d$/.test(v) &&
  !isNaN(Date.parse(v)) &&
  iso(new Date(v)) === v
    ? v
    : "";
const shift = (date: string, n: number) =>
  iso(new Date(Date.parse(date) + n * 86400000));
export async function Overview({
  actor,
  q,
}: {
  actor: Actor;
  q: Record<string, string | undefined>;
}) {
  const db = database(),
    admin = actor.role === "administrator",
    params = [admin, actor.employee],
    scope = " e.category<>'careers' and ($1::boolean or e.employee=$2)",
    today = iso(new Date(new Date().getTime() + 19800000)),
    period = q.period === "1" || q.period === "30" ? Number(q.period) : 7;
  const from = valid(q.from) || shift(today, 1 - period),
    to = valid(q.to) || today,
    day = valid(q.day) || today;
  const start = from <= to && from >= shift(to, -89) ? from : shift(to, -6);
  const counts = (
    await db.query(
      `select count(*) filter(where e.status='NEW') fresh,count(*) filter(where e.follow_up<$3 and e.status<>'CLOSED') late,count(*) filter(where e.employee=$2 and status<>'CLOSED') mine from enquiries e where ${scope}`,
      [...params, today],
    )
  ).rows[0];
  const review = admin
    ? (
        await db.query(
          "select count(*) n from documents where state='IN_REVIEW'",
        )
      ).rows[0].n
    : counts.mine;
  const chart = (
    await db.query(
      `select d::date::text AS "day",count(e.id)::int n from generate_series($3::date,$4::date,interval '1 day') d left join enquiries e on (e.created_at at time zone 'Asia/Kolkata')::date=d::date and ${scope} group by 1 order by 1`,
      [...params, start, to],
    )
  ).rows;
  const max = Math.max(1, ...chart.map((r) => r.n)),
    month = day.slice(0, 7) + "-01",
    first = new Date(month);
  const monthLink = (n: number) =>
    iso(new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + n, 1)));
  const rows = (
    await db.query(
      `select e.id,e.follow_up::text due,e.status,e.details->>'organization' company,s.display_name from enquiries e left join staff s on s.id=e.employee where ${scope} and e.status<>'CLOSED' and (e.follow_up>=$3 and e.follow_up<$4 or e.employee=$2) order by e.follow_up nulls last`,
      [...params, month, monthLink(1)],
    )
  ).rows;
  const dates = Array.from(
      { length: new Date(shift(monthLink(1), -1)).getUTCDate() },
      (_, i) => shift(month, i),
    ),
    agenda = rows.filter((r) => r.due === day);
  const href = (selected: string) =>
    "/admin?day=" + selected + "&from=" + start + "&to=" + to;
  const links = [
    ["New enquiries", counts.fresh, "/admin/enquiries?filter=New", Inbox],
    [
      admin ? "Waiting for review" : "My work",
      review,
      admin
        ? "/admin/content?state=IN_REVIEW"
        : "/admin/enquiries?filter=My%20work",
      FileCheck2,
    ],
    [
      "Overdue follow-ups",
      counts.late,
      "/admin/enquiries?filter=Overdue",
      CalendarClock,
    ],
  ] as const;
  const urgent = (
    await db.query(
      `select e.id,e.follow_up::text due,e.status,e.details->>'organization' company,s.display_name from enquiries e left join staff s on s.id=e.employee where ${scope} and e.status not in ('CLOSED','LOST','WON') order by e.employee=$2 desc nulls last,e.follow_up nulls last limit 5`,
      params,
    )
  ).rows;
  return (
    <div className="overview">
      <div className="row spread">
        <div>
          <h1>Website administration</h1>
          <small>Signed in as {actor.role} · Current backlog</small>
        </div>
        <div className="row">
          {[1, 7, 30].map((n) => (
            <a
              key={n}
              href={"/admin?period=" + n}
              className={"chip " + (period === n && !q.from ? "on" : "")}
            >
              {n === 1 ? "Today" : n + " days"}
            </a>
          ))}
          <details>
            <summary>Custom dates</summary>
            <form className="row">
              <label>
                From
                <input name="from" type="date" defaultValue={start} />
              </label>
              <label>
                To
                <input name="to" type="date" defaultValue={to} />
              </label>
              <button>Apply dates</button>
            </form>
          </details>
        </div>
      </div>
      {admin && (
        <div className="row quick">
          <Link
            prefetch={false}
            href="/admin/edit?path=%2F"
            className="primary"
          >
            Edit homepage
          </Link>
          <Link
            prefetch={false}
            href="/admin/services?create=1#new-service"
            className="chip"
          >
            Add networking service
          </Link>
        </div>
      )}
      <div className="stats">
        {links.map(([label, n, url, Icon]) => (
          <a href={url} key={label} className="panel">
            <i>
              <Icon />
            </i>
            <div>
              <small>{label}</small>
              <strong>{n}</strong>
            </div>
            <ArrowUpRight />
          </a>
        ))}
      </div>
      <div className="overviewgrid">
        <div>
          <section className="panel">
            <div className="spread row">
              <h2>Enquiry volume</h2>
              <small>
                {start} – {to} · IST
              </small>
            </div>
            <div className="bars" aria-hidden>
              {chart.map((r) => (
                <div key={r.day}>
                  <b>{chart.length <= 14 ? r.n : ""}</b>
                  <span
                    title={r.day + " · " + r.n}
                    style={{ height: Math.max(2, (r.n / max) * 120) }}
                  />
                  <small>{chart.length <= 14 ? r.day.slice(-2) : ""}</small>
                </div>
              ))}
            </div>
            <details>
              <summary>Daily totals · all services</summary>
              {chart.map((r) => (
                <p key={r.day}>
                  {r.day} · {r.n}
                </p>
              ))}
            </details>
          </section>
          <section className="panel">
            <div className="row spread">
              <h2>My work</h2>
              <Link prefetch={false} href="/admin/enquiries?filter=My%20work">
                My assignments
              </Link>
            </div>
            {urgent.map((r) => (
              <a
                key={r.id}
                className="record row spread"
                href={"/admin/enquiries?id=" + r.id}
              >
                <div>
                  <b>{r.company || "Individual enquiry"}</b>
                  <br />
                  <small>
                    {r.display_name || "Assign an employee"} · {r.status}
                  </small>
                </div>
                <span className={r.due && r.due < today ? "late" : ""}>
                  {r.due || "Set follow-up"}
                </span>
              </a>
            ))}
            {!urgent.length && <p>No open enquiries.</p>}
          </section>
        </div>
        <section className="panel agenda">
          <div className="row spread">
            <a aria-label="Previous month" href={href(monthLink(-1))}>
              <ChevronLeft />
            </a>
            <b>
              {first.toLocaleString("en-IN", {
                month: "long",
                year: "numeric",
                timeZone: "UTC",
              })}
            </b>
            <a aria-label="Next month" href={href(monthLink(1))}>
              <ChevronRight />
            </a>
          </div>
          <div className="month">
            {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((w) => (
              <small key={w}>{w}</small>
            ))}
            {dates.map((d, i) => (
              <a
                key={d}
                aria-label={
                  d + (rows.some((r) => r.due === d) ? " follow-up" : "")
                }
                className={rows.some((r) => r.due === d) ? "dot" : ""}
                aria-current={d === day ? "date" : undefined}
                style={
                  i === 0
                    ? { gridColumnStart: ((first.getUTCDay() + 6) % 7) + 1 }
                    : {}
                }
                href={href(d)}
              >
                {i + 1}
              </a>
            ))}
          </div>
          <h2>{day === today ? "Today’s agenda" : day}</h2>
          <small>Follow-ups · IST</small>
          {agenda.map((r) => (
            <a
              className="record"
              href={"/admin/enquiries?id=" + r.id}
              key={r.id}
            >
              {r.company || "Review enquiry"} · {r.display_name || "Unassigned"}
            </a>
          ))}
          {!agenda.length && <p>No follow-ups due.</p>}
          {admin && (
            <>
              <Link
                prefetch={false}
                className="record"
                href="/admin/access-requests"
              >
                Review access requests
              </Link>
              <Link
                prefetch={false}
                className="record"
                href="/admin/notifications"
              >
                Check delivery health
              </Link>
              <small>Updated {nowIndia(new Date())} IST</small>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
