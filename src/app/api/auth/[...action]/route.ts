import { Auth } from "@auth/core";
import PostgresAdapter from "@auth/pg-adapter";
import { authSettings, providerId } from "@/cms/access";
import { database } from "@/db/connect";
async function handler(request: Request) {
  const config = authSettings();
  if (!config || request.headers.get("host") !== new URL(config.origin).host)
    return new Response("Identity service unavailable", { status: 503 });
  const provider = providerId(config.issuer);
  const incoming = new URL(request.url);
  const canonical = new Request(
    config.origin + incoming.pathname + incoming.search,
    request,
  );
  const res = await Auth(canonical, {
    basePath: "/api/auth",
    secret: config.secret,
    trustHost: true,
    useSecureCookies: config.secure,
    adapter: PostgresAdapter(database()),
    session: { strategy: "database", maxAge: 8 * 3600 },
    providers: [
      {
        id: provider,
        name: "VSGH single sign-on",
        type: "oidc",
        style: { logo: "/images/vsgh-india-logo.png" },
        issuer: config.issuer,
        clientId: config.clientId,
        clientSecret: config.clientSecret,
        checks: ["pkce", "state", "nonce"],
        authorization: {
          params: { scope: "openid profile email", prompt: "login" },
        },
        profile(p) {
          return { id: p.sub, name: p.name, email: p.email };
        },
        account() {
          return {};
        },
      },
    ],
    callbacks: {
      async signIn({ profile }) {
        if (
          !profile?.sub ||
          !Array.isArray(profile.amr) ||
          !profile.amr.includes("mfa")
        )
          return false;
        const { rowCount } = await database().query(
          "SELECT 1 FROM staff WHERE issuer=$1 AND subject=$2 AND active UNION ALL SELECT 1 FROM memberships WHERE issuer=$1 AND subject=$2",
          [config.issuer, profile.sub],
        );
        return Boolean(rowCount);
      },
    },
  });
  const response = new Response(res.body, res);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
export { handler as GET, handler as POST };
