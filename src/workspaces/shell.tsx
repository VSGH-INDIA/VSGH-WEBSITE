"use client";
import Link from "next/link";
import { useState, useRef, useEffect } from "react";
import {
  Menu,
  Search,
  Inbox,
  Star,
  Send,
  FilePen,
  Trash2,
  Archive,
  ShieldAlert,
  LayoutDashboard,
  Globe,
  Users,
  Settings,
  BriefcaseBusiness,
  CalendarDays,
  Image as ImageIcon,
  PanelsTopLeft,
  ChevronRight,
  LogOut,
  Mail,
  Building2,
  FolderOpen,
  LifeBuoy,
  CheckCheck,
  Plus,
  Bell,
  ArrowUpRight,
  PenLine,
  List,
  History,
} from "lucide-react";
import Image from "next/image";
import "./workspace.css";
const icons: Record<string, typeof Mail> = {
  Dashboard: LayoutDashboard,
  Website: Globe,
  Homepage: PanelsTopLeft,
  Services: BriefcaseBusiness,
  Media: ImageIcon,
  Customers: Building2,
  Projects: FolderOpen,
  Support: LifeBuoy,
  Notifications: Bell,
  Publishing: CheckCheck,
  Enquiries: Inbox,
  Audit: History,
  "Staff access": Users,
  "Site settings": Settings,
  "Access requests": Users,
  Inbox,
  Starred: Star,
  Sent: Send,
  Drafts: FilePen,
  Trash: Trash2,
  Archive,
  Spam: ShieldAlert,
  Settings,
  "Mail administration": Settings,
  "My calendar": CalendarDays,
  "Sign out": LogOut,
  Compose: PenLine,
};
export type Item = [string, string, string];
export function Shell({
  name,
  role,
  mail = false,
  other,
  items,
  active,
  children,
  local,
  tools,
  extra,
}: {
  name: string;
  role: string;
  mail?: boolean;
  other: boolean;
  items: Item[];
  active: string;
  children: React.ReactNode;
  local: boolean;
  tools?: boolean;
  extra?: React.ReactNode;
}) {
  const [term, set] = useState(""),
    [mini, toggle] = useState(false),
    [open, show] = useState(false),
    button = useRef<HTMLButtonElement>(null);
  const [mobile, setMobile] = useState(false);
  useEffect(() => {
    const media = matchMedia("(max-width:960px)");
    const update = () => setMobile(media.matches);
    update();
    media.addEventListener("change", update);
    if (other)
      void fetch("/api/workspace", {
        method: "POST",
        body: mail ? "mail" : "cms",
        credentials: "same-origin",
      }).catch(() => {});
    return () => media.removeEventListener("change", update);
  }, [other, mail]);
  const links = items.filter(([label]) =>
    label.toLowerCase().includes(term.toLowerCase()),
  );
  return (
    <main
      id="main"
      className={
        "v22 " +
        (mini ? "mini " : "") +
        (open ? "opened " : "") +
        (mail ? "post" : "office")
      }
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          show(false);
          button.current?.focus();
        }
      }}
    >
      <nav
        aria-label={mail ? "Mail navigation" : "CMS navigation"}
        className="rail"
        id="rail"
      >
        <div className="mark">
          <Image
            src="/images/vsgh-india-logo.png"
            width={54}
            height={38}
            alt="VSGH"
          />
          <b>{mail ? "Mail" : "Workspace"}</b>
          <button
            type="button"
            aria-label="Close menu"
            onClick={() => {
              show(false);
              button.current?.focus();
            }}
          >
            ×
          </button>
        </div>
        <div className="persona">
          <span>
            {name
              .split(" ")
              .map((s) => s[0])
              .join("")
              .slice(0, 2)}
          </span>
          <div>
            <b>{name}</b>
            <small>{role}</small>
          </div>
        </div>
        {other && (
          <a className="switch" href={mail ? "/admin" : "/mail"}>
            <span>{mail ? <LayoutDashboard /> : <Mail />}</span>
            <em>{mail ? "Open CMS" : "Open Mail"}</em>
            <ChevronRight />
          </a>
        )}
        {extra}
        <label className="find">
          <Search />
          <input
            type="search"
            placeholder="Find a section"
            aria-label="Find a section"
            value={term}
            onChange={(e) => set(e.target.value)}
          />
        </label>
        {links.map(([label, url, group], i) => {
          const Icon = icons[label] || List;
          return (
            <div key={url}>
              {links[i - 1]?.[2] !== group && (
                <small className="group">{group}</small>
              )}
              <a
                aria-label={label}
                title={label}
                href={url}
                aria-current={active === label ? "page" : undefined}
                className={label === "Compose" ? "primary" : ""}
              >
                <Icon />
                <em>{label}</em>
              </a>
            </div>
          );
        })}
        {!links.length && <p>No matching sections.</p>}
        <Link prefetch={false} href="/api/auth/signout" aria-label="Sign out">
          <LogOut />
          <em>Sign out</em>
        </Link>
      </nav>
      <div className="workarea">
        <header className="bar">
          <button
            type="button"
            ref={button}
            aria-controls="rail"
            aria-label="Toggle navigation"
            aria-expanded={mobile ? open : !mini}
            onClick={() =>
              mobile
                ? (show(!open),
                  !open &&
                    requestAnimationFrame(() =>
                      document
                        .querySelector<HTMLButtonElement>("#rail .mark button")
                        ?.focus(),
                    ))
                : toggle(!mini)
            }
          >
            <Menu />
          </button>
          <strong>
            {mail ? "Mail" : "CMS"} <span> / </span>
            {active}
          </strong>
          <small>{local ? "Local demo · mail captured" : "VSGH India"}</small>
          {tools && (
            <>
              <Link
                prefetch={false}
                href="/admin/notifications"
                aria-label="Notifications and alerts"
              >
                <Bell />
              </Link>
              <Link
                prefetch={false}
                href="/admin/services?create=1#new-service"
                aria-label="Quick create service"
              >
                <Plus />
              </Link>
            </>
          )}
          <Link prefetch={false} href="/" aria-label="View website">
            <span>View website</span>
            <ArrowUpRight />
          </Link>
        </header>
        <div className="canvas">{children}</div>
      </div>
    </main>
  );
}
