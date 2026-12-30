# VSGH Website 2.2 · Owner-approved development

The owner personally reviewed and formally approved Website 2.2 for publication. [Release scope and remaining checks](RELEASE-AND-RECOVERY.md).

**Historical local review · 29 December 2026.** The owner approved 2.1. This record covers the changes since local commit `6380efd`, on `codex/vsgh-2-2-cms-mail`. Nothing was pushed. The production domain still serves the public snapshot at `b598fe80`. Local publishing cannot change it.

The persistent Mac web build runs `93c5eff`. `50947ce` added integration tests. `04e8bfe` added the recovery drill, applied to the local demo. See [the evidence register](ACCEPTANCE.md) for run boundaries. The original public pages, custom CMS, editorial checks, PostgreSQL queue and portal remain. Changes include a shared responsive shell, owner register, independent signup and approvals, per-mailbox permissions, local capture, an Exchange adapter and two transactional identities.

## Use the Mac

Use Node 24, npm, Python 3, OpenSSL with req -addext and installed Playwright Chromium. Run from the checkout under your Mac login. Keep secrets outside the repository. First use may download locked dependencies.

```sh
npm run demo:start
npm run demo:status
npm run demo:open
```

Start builds if stopped, then starts a private launchd job and pairs the default browser. Open pairs another browser session after a restart. Never share the pairing file. Sign in through company sign-in, choose VSGH single sign-on, then Leela Rao. All people are fictional. The mail capture and MFA simulation are local only.

| Purpose            | Local location                                                                                                                                                                                                                                                             |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Website and portal | [Home](http://127.0.0.1:4220/) · [Portal](http://127.0.0.1:4220/portal)                                                                                                                                                                                                    |
| Staff              | [Choose a workspace](http://127.0.0.1:4220/employee) · [Owner walkthrough](http://127.0.0.1:4220/demo)                                                                                                                                                                     |
| CMS                | [Signup](http://127.0.0.1:4220/admin/signup) · [Login](http://127.0.0.1:4220/admin/login) · [Dashboard](http://127.0.0.1:4220/admin) · [Staff](http://127.0.0.1:4220/admin/users) · [Approvals](http://127.0.0.1:4220/admin/access-requests)                               |
| Mail               | [Signup](http://127.0.0.1:4220/mail/signup) · [Login](http://127.0.0.1:4220/mail/login) · [Mail](http://127.0.0.1:4220/mail) · [Inbox](http://127.0.0.1:4220/mail/inbox) · [Compose](http://127.0.0.1:4220/mail/compose) · [Settings](http://127.0.0.1:4220/mail/settings) |
| Operations         | [Mail administration](http://127.0.0.1:4220/mail/admin) · [Queue](http://127.0.0.1:4220/admin/notifications) · [Captured deliveries](http://127.0.0.1:4220/demo/inbox)                                                                                                     |

Use `npm run demo:stop` to stop 2.2 only. Records remain in the private owner-demo-22 directory under the Mac user's Library/Application Support/VSGH. The approved 2.1 job on 4210 has its own directory, database and pairing. Do not share database files, keys, logs or browser profiles. The demonstration is available while this Mac and login session run. Restart after logout or reboot.

## Engineering

Run `npm run verify:v22` on the Mac. It creates disposable databases, TLS issuer and app processes, runs the retained suite and new workflows, then removes the temporary store. Allow exclusive use of ports 4240–4242, 4271 and 54249. Set VSGH_EVIDENCE to a new protected directory to keep evidence. Set VSGH_ARCHIVE to the authorized archive and VSGH_SNAPSHOT_FILE to the protected pinned release env file for those two additional checks. Missing optional inputs limit the resulting proof. Use `npm run demo:check` only for navigation against the persistent demo. Never run the modifying tour on owner work.

[Design](DESIGN-AND-UX.md) · [Owner guide](OWNER-GUIDE.md) · [Identity](IDENTITY-AND-ACCESS.md) · [Mail](MAIL-OPERATIONS.md) · [Configuration names](../../.env.example) · [Costs and decisions](HOSTING-AND-COSTS.md) · [Release and recovery](RELEASE-AND-RECOVERY.md) · [Acceptance](ACCEPTANCE.md)
