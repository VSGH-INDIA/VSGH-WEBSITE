"use client";
import { useActionState, type ReactNode } from "react";
import { portalAction } from "./actions";
export function PortalForm({
  tenant,
  action,
  children,
  label,
}: {
  tenant: string;
  action: string;
  children: ReactNode;
  label: string;
}) {
  const [msg, submit, pending] = useActionState(portalAction, "");
  return (
    <form action={submit}>
      <input type="hidden" name="tenant" value={tenant} />
      <input type="hidden" name="action" value={action} />
      {children}
      <button disabled={pending}>{label}</button>
      <output aria-live="polite">{msg}</output>
    </form>
  );
}
