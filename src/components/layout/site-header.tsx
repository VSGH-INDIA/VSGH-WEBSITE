"use client";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef } from "react";
import { CORPORATE_NAV, isPrimaryNavCurrent } from "@/lib/navigation";
export function SiteHeader({
  primary,
  paths,
}: {
  primary: readonly { href: string; label: string }[];
  paths: readonly string[];
}) {
  const pathname = usePathname(),
    menu = useRef<HTMLDetailsElement>(null);
  function close(focus = false) {
    if (menu.current) {
      menu.current.open = false;
      if (focus) menu.current.querySelector("summary")?.focus();
    }
  }
  return (
    <header
      className="v2-header"
      onKeyDown={(e) => {
        if (e.key === "Escape") close(true);
      }}
    >
      <Link href="/" aria-label="VSGH India Pvt Ltd home" className="v2-brand">
        <Image
          src="/images/vsgh-india-logo.png"
          alt=""
          width={42}
          height={42}
          priority
        />
        <strong>
          VSGH <small>India Pvt Ltd</small>
        </strong>
      </Link>
      <nav aria-label="Primary navigation">
        {primary.map((n) => (
          <Link
            key={n.href}
            href={n.href}
            aria-current={
              isPrimaryNavCurrent(n.href, pathname) ? "page" : undefined
            }
          >
            {n.label}
          </Link>
        ))}
      </nav>
      {paths.includes("/contact") && (
        <Link
          className="survey-link"
          href="/contact?enquiry=network-site-survey"
        >
          Request a Site Survey
        </Link>
      )}
      <details
        ref={menu}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) close();
        }}
      >
        <summary aria-label="Site menu">Menu</summary>
        <div
          className="v2-menu"
          onClick={(e) => {
            if ((e.target as HTMLElement).closest("a")) close();
          }}
        >
          {paths.includes("/it-solutions") && (
            <details open>
              <summary>Network solutions</summary>
              <Link href="/it-solutions">IT division</Link>
              {paths.includes("/it-solutions/network-services") && (
                <Link href="/it-solutions/network-services">
                  Network services
                </Link>
              )}
              {paths.includes("/industries") && (
                <Link href="/industries">Industries</Link>
              )}
            </details>
          )}
          <details open>
            <summary>Company & divisions</summary>
            {CORPORATE_NAV.filter((n) => paths.includes(n.href)).map((n) => (
              <Link key={n.href} href={n.href}>
                {n.label}
              </Link>
            ))}
            {paths.includes("/business/global-programmes") && (
              <Link href="/business/global-programmes">Global programmes</Link>
            )}
          </details>
        </div>
      </details>
    </header>
  );
}
