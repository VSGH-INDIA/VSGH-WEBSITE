// The mock provider is installed only in the isolated local fixture directory.
import { createRequire } from "node:module";
import { resolve, join } from "node:path";
import { pathToFileURL } from "node:url";
import { readFileSync } from "node:fs";
const directory = resolve(process.argv[2] ?? "");
if (!process.argv[2] || process.env.VERCEL)
  throw Error("Supply an isolated local fixture directory");
const require = createRequire(join(directory, "package.json"));
const { OAuth2Server, Events } = await import(
  pathToFileURL(require.resolve("oauth2-mock-server"))
);
const provider = new OAuth2Server(
  join(directory, "key.pem"),
  join(directory, "cert.pem"),
);
await provider.issuer.keys.generate("RS256");
provider.service.on(Events.BeforeTokenSigning, (token) => {
  const subject = readFileSync(join(directory, "subject"), "utf8").trim();
  if (
    ![
      "no-mfa",
      "administrator",
      "employee-a",
      "employee-b",
      "customer",
      "outsider",
      "unassigned",
      "auditor",
      "technical-two",
      "editor",
      "operator",
      "business",
      "technical",
      "publisher",
    ].includes(subject)
  )
    throw Error("Unknown fixture role");
  Object.assign(token.payload, {
    sub: subject,
    name: "Acceptance " + subject,
    email: subject + "@example.invalid",
    email_verified: true,
    amr: subject === "no-mfa" ? ["pwd"] : ["pwd", "mfa"],
  });
});
await provider.start(
  Number(process.env.VSGH_FIXTURE_PORT ?? 54519),
  "localhost",
);
console.log("Loopback test issuer listening");
