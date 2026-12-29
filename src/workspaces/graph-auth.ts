import {
  ConfidentialClientApplication,
  CryptoProvider,
} from "@azure/msal-node";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { configuration } from "@/lib/activation";
import { database } from "@/db/connect";
import type { Person } from "./permissions";
import { check } from "@/cms/directory";
const scopes = ["Mail.ReadWrite.Shared", "Mail.Send.Shared"];
function config() {
  const e = process.env,
    c = configuration();
  check(
    (c.production || c.staging) &&
      e.GRAPH_TENANT_ID &&
      /^[a-f0-9-]{36}$/i.test(e.GRAPH_TENANT_ID) &&
      e.GRAPH_CLIENT_ID &&
      e.GRAPH_CLIENT_SECRET &&
      e.GRAPH_CACHE_KEY &&
      /^[a-f\d]{64}$/i.test(e.GRAPH_CACHE_KEY),
  );
  return {
    client: new ConfidentialClientApplication({
      auth: {
        authority: "https://login.microsoftonline.com/" + e.GRAPH_TENANT_ID,
        clientId: e.GRAPH_CLIENT_ID,
        clientSecret: e.GRAPH_CLIENT_SECRET,
      },
    }),
    key: Buffer.from(e.GRAPH_CACHE_KEY, "hex"),
    redirectUri: e.AUTH_URL + "/mail/callback",
  };
}
function seal(data: string, context: string) {
  const iv = randomBytes(12),
    cipher = createCipheriv("aes-256-gcm", config().key, iv);
  cipher.setAAD(Buffer.from(context));
  const encrypted = Buffer.concat([cipher.update(data), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]);
}
function open(data: Buffer, context: string) {
  const cipher = createDecipheriv(
    "aes-256-gcm",
    config().key,
    data.subarray(0, 12),
  );
  cipher.setAAD(Buffer.from(context));
  cipher.setAuthTag(data.subarray(12, 28));
  return Buffer.concat([
    cipher.update(data.subarray(28)),
    cipher.final(),
  ]).toString();
}
export async function connectGraph(p: Person) {
  check(p.graph && p.session.fresh);
  const { client, redirectUri } = config(),
    state = randomBytes(32).toString("hex"),
    pkce = await new CryptoProvider().generatePkceCodes();
  return {
    cookie: seal(
      JSON.stringify({
        state,
        verifier: pkce.verifier,
        until: Date.now() + 300000,
      }),
      p.session.session,
    ).toString("base64url"),
    url: await client.getAuthCodeUrl({
      redirectUri,
      scopes,
      state,
      codeChallenge: pkce.challenge,
      codeChallengeMethod: "S256",
      prompt: "login",
      loginHint: p.email,
    }),
  };
}
export async function completeGraph(
  p: Person,
  cookie: string,
  code: string,
  state: string,
) {
  const v = JSON.parse(
    open(Buffer.from(cookie, "base64url"), p.session.session),
  );
  check(
    p.graph && p.session.fresh && Date.now() < v.until && state === v.state,
  );
  const { client, redirectUri } = config();
  const r = await client.acquireTokenByCode({
    scopes,
    redirectUri,
    code,
    codeVerifier: v.verifier,
  });
  check(
    r.tenantId === process.env.GRAPH_TENANT_ID &&
      r.account?.localAccountId === p.graph &&
      scopes.every((s) => r.scopes.includes(s)),
  );
  await save(p, client);
}
async function save(p: Person, client: ConfidentialClientApplication) {
  const result = await database().query(
    "update principals set graph_cache=$2 where id=$1 and enabled and graph_id=$3 and exists(select 1 from sessions where id=$4 and expires>now())",
    [
      p.id,
      seal(client.getTokenCache().serialize(), p.id),
      p.graph,
      p.session.session,
    ],
  );
  check(result.rowCount);
}
export async function graphToken(p: Person) {
  check(p.graph);
  const data = (
    await database().query(
      "select graph_cache from principals where id=$1 and enabled and graph_id=$2",
      [p.id, p.graph],
    )
  ).rows[0]?.graph_cache;
  check(data);
  const { client } = config(),
    cache = client.getTokenCache();
  cache.deserialize(open(data, p.id));
  const account = (await cache.getAllAccounts()).find(
    (x) =>
      x.localAccountId === p.graph &&
      x.tenantId === process.env.GRAPH_TENANT_ID,
  );
  check(account);
  const r = await client.acquireTokenSilent({ account, scopes });
  check(r?.accessToken);
  if (!r.fromCache) await save(p, client);
  return r.accessToken;
}
