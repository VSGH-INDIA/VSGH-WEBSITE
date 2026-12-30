"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
export function MailboxRefresh({
  enabled,
  count,
}: {
  enabled: boolean;
  count: number;
}) {
  const router = useRouter();
  useEffect(() => {
    const previous = document.title;
    if (count) document.title = "(" + count + ") VSGH Mail";
    const timer = setInterval(() => {
      if (
        enabled &&
        document.visibilityState === "visible" &&
        document.activeElement === document.body &&
        !document.querySelector("details[open]")
      )
        router.refresh();
    }, 60000);
    return () => {
      clearInterval(timer);
      document.title = previous;
    };
  }, [enabled, count, router]);
  return null;
}
