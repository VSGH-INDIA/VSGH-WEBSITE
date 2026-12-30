import { jwtVerify, createRemoteJWKSet } from "jose";
import { configuration } from "@/lib/activation";
import { admit } from "@/cms/directory";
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
    ...(configuration().local && process.env.VSGH_OWNER_DEMO === "1"
      ? {
          cookies: Object.fromEntries(
            Object.entries({
              sessionToken: "session-token",
              callbackUrl: "callback-url",
              csrfToken: "csrf-token",
              pkceCodeVerifier: "pkce",
              state: "state",
              nonce: "nonce",
            }).map(([k, n]) => [
              k,
              {
                name: "vsgh22." + n,
                options: {
                  path: "/",
                  httpOnly: true,
                  sameSite: "lax",
                  secure: false,
                },
              },
            ]),
          ),
        }
      : {}),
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
      async signIn({ profile, account }) {
        if (!account?.id_token) return false;
        try {
          const discovery = await fetch(
            config.issuer.replace(/\/$/, "") +
              "/.well-known/openid-configuration",
            { redirect: "error", signal: AbortSignal.timeout(5000) },
          );
          const meta = await discovery.json();
          if (
            meta.issuer !== config.issuer ||
            new URL(meta.jwks_uri).protocol !== "https:"
          )
            return false;
          const { payload } = await jwtVerify(
            account.id_token,
            createRemoteJWKSet(new URL(meta.jwks_uri)),
            {
              issuer: config.issuer,
              audience: config.clientId,
              algorithms: ["RS256", "ES256", "PS256"],
              requiredClaims: ["sub", "iat", "exp", "amr"],
            },
          );
          if (
            !payload.sub ||
            payload.sub !== account.providerAccountId ||
            payload.sub !== profile?.sub ||
            !Array.isArray(payload.amr) ||
            !payload.amr.includes("mfa") ||
            (payload.azp && payload.azp !== config.clientId)
          )
            return false;
        } catch {
          return false;
        }

        if (
          !profile?.sub ||
          !Array.isArray(profile.amr) ||
          !profile.amr.includes("mfa")
        )
          return false;
        return admit(
          config.issuer,
          profile.sub,
          typeof profile.email === "string" ? profile.email : undefined,
          profile.email_verified === true,
        );
      },
    },
  });
  const response = new Response(res.body, res);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
export { handler as GET, handler as POST };
