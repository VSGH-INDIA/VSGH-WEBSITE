import { Signup } from "@/workspaces/signup";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string>>;
}) {
  return <Signup mail={false} q={await searchParams} />;
}
