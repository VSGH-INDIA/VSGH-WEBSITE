import { workspace, localMail } from "@/workspaces/permissions";
import { People } from "@/workspaces/people";
import { Shell } from "@/workspaces/shell";
import { notFound } from "next/navigation";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string>>;
}) {
  const p = await workspace();
  if (!p || p.cms?.role !== "administrator") notFound();
  return (
    <Shell
      name={p.name}
      local={localMail()}
      role={p.seat ? "Superadmin" : "CMS administrator"}
      other={!!p.boxes.length || p.admin}
      items={[
        ["Dashboard", "/admin", "Overview"],
        ["Staff access", "/admin/users", "People"],
        ["Access requests", "/admin/access-requests", "People"],
      ]}
      active="Access requests"
    >
      <People p={p} cms q={await searchParams} />
    </Shell>
  );
}
