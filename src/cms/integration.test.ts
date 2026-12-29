import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { database } from "../db/connect";
import { edit } from "./editorial";
import { networkHome } from "../content/network";
import { work } from "./work";
import type { Actor } from "./access";
import { transaction } from "../db/connect";
import { receive, dispatch, recordDelivery } from "./enquiries";
import { portfolio, portalChange } from "./portal";
import { contactEnquirySchema } from "../lib/contact-validation";
const url = process.env.VSGH_TEST_DATABASE_URL;
// These tests write fixture records and may run only in a named disposable database.
describe.skipIf(!url)("isolated PostgreSQL acceptance", () => {
  const testPath = "/projects/acceptance-" + randomUUID(),
    actor = { id: randomUUID(), role: "editor" as const };
  let id: string;
  const content = {
    ...networkHome.content,
    title: "Release fixture",
    featured: [],
    sections: [],
  };
  beforeAll(() => {
    if (
      !url ||
      !["localhost", "127.0.0.1"].includes(new URL(url).hostname) ||
      !new URL(url).pathname.endsWith("_test")
    )
      throw Error("Use an isolated local *_test database");
    process.env.DATABASE_URL = url;
  });
  it("CMS-02/03/05/06 separates draft edits, independent approval, publish and rollback", async () => {
    const db = database();
    id = (
      await db.query(
        "INSERT INTO documents(kind,path) VALUES('project',$1) RETURNING id",
        [testPath],
      )
    ).rows[0].id;
    await db.query(
      "INSERT INTO revisions(document_id,version,payload,hash,actor) VALUES($1,1,$2,'controlled-fixture',$3)",
      [id, content, actor.id],
    );
    await db.query("UPDATE documents SET draft=1 WHERE id=$1", [id]);
    await expect(edit(actor, testPath, 1, "publish")).rejects.toThrow(
      "Access denied",
    );
    for (const role of [
      "operator",
      "auditor",
      "editor",
      "business",
      "technical",
    ] as const) {
      await expect(
        edit({ id: randomUUID(), role }, testPath, 1, "publish"),
      ).rejects.toThrow("Access denied");
    }
    await expect(
      edit(actor, testPath + "' OR 'fixture'='fixture", 1, "save", content),
    ).rejects.toThrow("Revision changed");
    const competing = await Promise.allSettled([
      edit(actor, testPath, 1, "save", content),
      edit(actor, testPath, 1, "save", content),
    ]);
    expect(competing.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const approve = async (version: number) => {
      await edit(actor, testPath, version, "submit");
      await expect(
        edit({ ...actor, role: "technical" }, testPath, version, "technical"),
      ).rejects.toThrow("independent");
      await edit(
        { id: "technical", role: "technical" },
        testPath,
        version,
        "technical",
      );
      await edit(
        { id: "business", role: "business" },
        testPath,
        version,
        "business",
      );
      await edit(
        { id: "publisher", role: "publisher" },
        testPath,
        version,
        "publish",
      );
    };
    await approve(2);
    await edit(actor, testPath, 2, "save", {
      ...content,
      title: "Revision three",
    });
    expect(
      (await db.query("SELECT published FROM documents WHERE id=$1", [id]))
        .rows[0].published,
    ).toBe(2);
    await approve(3);
    await edit(
      { id: "publisher", role: "publisher" },
      testPath,
      3,
      "rollback",
      undefined,
      2,
    );
    expect(
      (await db.query("SELECT published FROM documents WHERE id=$1", [id]))
        .rows[0].published,
    ).toBe(2);
    await edit(
      { id: "publisher", role: "publisher" },
      testPath,
      3,
      "unpublish",
    );
    expect(
      (await db.query("SELECT published FROM documents WHERE id=$1", [id]))
        .rows[0].published,
    ).toBeNull();
    const movedPath = testPath + "-moved";
    await edit(actor, testPath, 3, "save", {
      ...content,
      canonicalPath: movedPath,
    });
    await approve(4);
    expect(
      (
        await db.query(
          "SELECT canonical,id FROM published_paths WHERE path=$1",
          [testPath],
        )
      ).rows[0],
    ).toEqual({ canonical: movedPath, id });
    await edit(
      { id: "publisher", role: "publisher" },
      movedPath,
      4,
      "unpublish",
    );
    expect(
      (
        await db.query("SELECT 1 FROM published_paths WHERE path=$1", [
          testPath,
        ])
      ).rowCount,
    ).toBe(0);
    await expect(
      db.query("UPDATE revisions SET hash='changed' WHERE document_id=$1", [
        id,
      ]),
    ).rejects.toThrow("Immutable");
  });
  it("LEAD-02/03 stores and delivers a retried request once", async () => {
    const payload = contactEnquirySchema.parse({
      requestKey: randomUUID(),
      name: "Test Operator",
      organization: "Example",
      email: "test@example.invalid",
      enquiryType: "network-rfq",
      message: "Request a non-binding fixture survey.",
      consent: true,
      formStartedAt: Date.now() - 2000,
    });
    const refs = await Promise.all([receive(payload), receive(payload)]);
    expect(refs[0]).toBe(refs[1]);
    await expect(
      receive({ ...payload, message: "A different fixture request." }),
    ).rejects.toThrow();
    let calls = 0;
    expect(await dispatch(async () => ({ ok: false }))).toBe("PENDING");
    await database().query(
      "UPDATE outbox SET next_attempt=now() WHERE enquiry_id=$1",
      [refs[0]],
    );
    const result = await Promise.all([
      dispatch(async () => {
        calls++;
        return { ok: true, id: randomUUID() };
      }),
      dispatch(async () => {
        calls++;
        return { ok: true, id: randomUUID() };
      }),
    ]);
    expect(result.sort()).toEqual(["EMPTY", "PROVIDER_ACCEPTED"]);
    expect(calls).toBe(1);
  });
  it("PORTAL-01/02 restricts ticket and maintenance operations to membership", async () => {
    const db = database();
    const { rows } = await db.query(
      "INSERT INTO tenants(name) VALUES('Test A'),('Test B') RETURNING id",
    );
    const a = rows[0].id,
      b = rows[1].id,
      person = {
        subject: randomUUID(),
        issuer: "urn:fixture",
        id: randomUUID(),
      };
    await db.query(
      "INSERT INTO memberships(issuer,subject,tenant_id,manager) VALUES($1,$2,$3,true)",
      [person.issuer, person.subject, a],
    );
    await portalChange(person, a, {
      action: "ticket",
      title: "Test ticket",
      category: "Maintenance",
      body: "Schedule a review.",
    });
    await expect(portfolio(person, b)).rejects.toThrow("Access denied");
    const ticket = (await portfolio(person, a)).tickets[0]!.id;
    expect(
      (
        await database().query(
          "update outbox set state='CANCELLED' where event_kind='TICKET' and ticket_id=$1 and state='PENDING'",
          [ticket],
        )
      ).rowCount,
    ).toBe(1);
    await expect(
      portalChange(person, b, { action: "message", ticket, body: "Update" }),
    ).rejects.toThrow("Access denied");
    await portalChange(person, a, {
      action: "status",
      ticket,
      status: "CLOSED",
      assigned: "Fixture staff",
    });
    await expect(
      portalChange(person, a, { action: "message", ticket, body: "Update" }),
    ).rejects.toThrow();
    await portalChange(person, a, {
      action: "agreement",
      tier: "Fixture",
      starts: "2026-01-01",
      ends: "2027-01-01",
      renewal: "2026-12-20",
    });
    const agreement = (await portfolio(person, a)).agreements[0]!.id;
    await portalChange(person, a, {
      action: "visit",
      agreement,
      note: "Fixture visit",
    });
    expect((await portfolio(person, a)).agreements[0]!.visits).toHaveLength(1);
  });
  it("AC02 AC04 disallows two different technical reviewers, rejection reuse and author review", async () => {
    const path = testPath + "-review",
      db = database();
    const r = (
      await db.query(
        "insert into documents(kind,path) values('project',$1) returning id",
        [path],
      )
    ).rows[0];
    await db.query(
      "insert into revisions(document_id,version,payload,hash,actor) values($1,1,$2,'uat',$3)",
      [r.id, content, actor.id],
    );
    await db.query("update documents set draft=1 where id=$1", [r.id]);
    await edit(actor, path, 1, "submit");
    await edit({ id: "first", role: "technical" }, path, 1, "technical");
    await expect(
      edit({ id: "second", role: "technical" }, path, 1, "technical"),
    ).rejects.toThrow("independent");
    await edit({ id: "reject", role: "business" }, path, 1, "reject");
    await expect(
      edit({ id: "release", role: "publisher" }, path, 1, "publish"),
    ).rejects.toThrow("Both reviews");
    await edit(actor, path, 1, "save", content);
    await expect(edit(actor, path, 1, "submit")).rejects.toThrow(
      "Revision changed",
    );
  });
  it("AC05 AC06 records early and repeated provider events, preserves final states and holds ambiguous jobs", async () => {
    const db = database(),
      provider = randomUUID(),
      event = randomUUID();
    const data = contactEnquirySchema.parse({
      name: "VSGH UAT",
      organization: "UAT",
      email: "visitor@example.invalid",
      enquiryType: "network-rfq",
      message: "UAT request for office wiring",
      consent: true,
      formStartedAt: Date.now() - 5000,
    });
    const id = await receive(data);
    await dispatch(async () => {
      await recordDelivery(event, provider, "email.delivered", new Date());
      return { ok: true, id: provider };
    });
    await recordDelivery(event, provider, "email.delivered", new Date());
    await recordDelivery(
      randomUUID(),
      provider,
      "email.delivery_delayed",
      new Date(),
    );
    expect(
      (await db.query("select state from outbox where enquiry_id=$1", [id]))
        .rows[0].state,
    ).toBe("DELIVERED_TO_MAIL_SERVER");
    expect(
      (await db.query("select 1 from mail_events where event_id=$1", [event]))
        .rowCount,
    ).toBe(1);
    await recordDelivery(randomUUID(), provider, "email.bounced", new Date());
    await recordDelivery(randomUUID(), provider, "email.delivered", new Date());
    expect(
      (await db.query("select state from outbox where enquiry_id=$1", [id]))
        .rows[0].state,
    ).toBe("BOUNCED");
    await recordDelivery(
      randomUUID(),
      provider,
      "email.complained",
      new Date(),
    );
    await recordDelivery(randomUUID(), provider, "email.delivered", new Date());
    expect(
      (await db.query("select state from outbox where enquiry_id=$1", [id]))
        .rows[0].state,
    ).toBe("COMPLAINT");
    const next = await receive(data);
    await db.query(
      "update outbox set first_attempt=now()-interval '24 hours',state='SENDING',attempts=3 where enquiry_id=$1",
      [next],
    );
    expect(
      await dispatch(async () => {
        throw Error("must not send");
      }),
    ).toBe("RECONCILE");
    await db.query(
      "delete from suppressions where address_hash=(select recipient_hash from outbox where enquiry_id=$1)",
      [id],
    );
  });
  it("AC06 recovers a timed-out provider attempt with the same key and one eventual receipt", async () => {
    const db = database();
    const ref = await receive(
      contactEnquirySchema.parse({
        name: "VSGH UAT",
        organization: "UAT",
        email: "timeout@example.invalid",
        enquiryType: "network-rfq",
        message: "Office cabling quotation test",
        consent: true,
        formStartedAt: Date.now() - 5000,
      }),
    );
    const provider = randomUUID();
    const keys: string[] = [];
    // The first call is accepted upstream but the HTTP response never arrives.
    expect(
      await dispatch(async (_, key) => {
        keys.push(key);
        await recordDelivery(
          randomUUID(),
          provider,
          "email.delivered",
          new Date(),
        );
        return new Promise<never>(() => {});
      }),
    ).toBe("PENDING");
    const pending = await db.query(
      "select id,attempts,provider_id,failure,next_attempt>now() as waiting from outbox where enquiry_id=$1",
      [ref],
    );
    expect(pending.rows).toEqual([
      {
        id: keys[0],
        attempts: 1,
        provider_id: null,
        failure: "Ambiguous provider response",
        waiting: true,
      },
    ]);
    await db.query("update outbox set next_attempt=now() where enquiry_id=$1", [
      ref,
    ]);
    expect(
      await dispatch(async (_, key) => {
        keys.push(key);
        return { ok: true, id: provider };
      }),
    ).toBe("PROVIDER_ACCEPTED");
    expect(keys).toEqual([pending.rows[0].id, pending.rows[0].id]);
    expect(
      (
        await db.query(
          "select state,provider_id,attempts from outbox where enquiry_id=$1",
          [ref],
        )
      ).rows,
    ).toEqual([
      { state: "DELIVERED_TO_MAIL_SERVER", provider_id: provider, attempts: 2 },
    ]);
    expect(
      (
        await db.query(
          "select count(*)::int n from mail_events where provider_id=$1",
          [provider],
        )
      ).rows[0].n,
    ).toBe(1);
  }, 20000);
  it("AC07 AC08 locks ownership, protects conversion, denies cross-scope writes and hides internal messages", async () => {
    const db = database(),
      issuer = process.env.OIDC_ISSUER ?? "https://local.invalid";
    const prior = process.env.OIDC_ISSUER;
    process.env.OIDC_ISSUER = issuer;
    try {
      const [owner, employee, other] = (
        await db.query(
          "insert into staff(issuer,subject,role,verified_at) select $1,gen_random_uuid()::text,u,now() from unnest(array['administrator','operator','operator']) u returning id",
          [issuer],
        )
      ).rows;
      const admin = {
        id: randomUUID(),
        employee: owner.id,
        role: "administrator" as const,
      };
      const id = await receive(
        contactEnquirySchema.parse({
          name: "VSGH UAT",
          organization: "UAT",
          email: "contact@example.invalid",
          enquiryType: "network-site-survey",
          message: "Site survey for new office",
          consent: true,
          formStartedAt: Date.now(),
        }),
      );
      const apply = (props: Record<string, string>, a: Actor = admin) =>
        transaction((c) => {
          const f = new FormData();
          for (const [k, v] of Object.entries(props)) f.set(k, v);
          return work(c, a, f);
        });
      const assignment = {
        id,
        action: "lead",
        employee: employee.id,
        status: "ASSIGNED",
        note: "Assign UAT",
        version: "1",
      };
      const results = await Promise.allSettled([
        apply(assignment),
        apply(assignment),
      ]);
      expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
      await apply({
        ...assignment,
        employee: other.id,
        version: "2",
        status: "QUALIFIED",
      });
      await expect(
        apply(
          { ...assignment, version: "3" },
          { id: randomUUID(), role: "operator", employee: employee.id },
        ),
      ).rejects.toThrow("Access denied");
      const tenant = (
        await db.query(
          "insert into tenants(name) values('VSGH UAT') returning id",
        )
      ).rows[0].id;
      const convert = {
        action: "convert",
        id,
        employee: other.id,
        tenant,
        title: "Office survey",
        scope: "Approved scope",
      };
      await apply(convert);
      await expect(apply(convert)).rejects.toThrow("already exists");
      expect(
        (
          await db.query(
            "select 1 from outbox where enquiry_id=$1 and event_kind='INTAKE'",
            [id],
          )
        ).rowCount,
      ).toBe(1);
      await apply({
        action: "open-ticket",
        tenant,
        title: "New request",
        employee: other.id,
      });
      const t = (
        await db.query("select id from tickets where tenant_id=$1", [tenant])
      ).rows[0].id;
      const who = { id: randomUUID(), issuer, subject: randomUUID() };
      await db.query(
        "insert into memberships(issuer,subject,tenant_id) values($1,$2,$3)",
        [issuer, who.subject, tenant],
      );
      const ticket = {
        id: t,
        action: "ticket",
        version: "1",
        employee: other.id,
        priority: "HIGH",
        status: "IN_PROGRESS",
        note: "staff only",
        audience: "internal",
      };
      await apply(ticket);
      expect((await portfolio(who, tenant)).messages).toHaveLength(0);
      await apply({
        ...ticket,
        version: "2",
        status: "RESOLVED",
        note: "Completed",
        audience: "public",
        confirm: "on",
      });
      await apply({ ...ticket, version: "3", status: "CLOSED" });
      await apply({ ...ticket, version: "4", status: "OPEN" });
      expect(
        (await portfolio(who, tenant)).messages.map((r) => r.body),
      ).toEqual(["Completed"]);
      await db.query("delete from memberships where tenant_id=$1", [tenant]);
      await expect(portfolio(who, tenant)).rejects.toThrow("Access denied");
      await db.query(
        "update outbox set state='CANCELLED' where enquiry_id=$1 or ticket_id=$2",
        [id, t],
      );
    } finally {
      if (prior) process.env.OIDC_ISSUER = prior;
      else delete process.env.OIDC_ISSUER;
    }
  });
  it("V22-03 all owners have the full editorial action set", async () => {
    const { actions, permitted } = await import("./editorial");
    for (const seat of [1, 2, 3])
      for (const action of actions)
        expect(
          permitted({ role: "administrator", seat, id: randomUUID() }, action),
        ).toBe(true);
  });
  it("V22-04 invited seat requires the bound identity and activates only once", async () => {
    const { verifyWorkspace } = await import("../workspaces/enroll");
    const issuer = "https://owner.example.invalid",
      subject = randomUUID(),
      email = "seat1@example.invalid";
    const db = database();
    await db.query(
      "insert into access_requests(workspace,issuer,email,name,department,responsibility,approved,seat,state,verified_subject) values('cms',$1,$2,'Test person','Owners','Global owner','administrator',1,'Invited',$3)",
      [issuer, email, subject],
    );
    expect(
      await transaction((c) =>
        verifyWorkspace(c, issuer, subject, "other@example.invalid"),
      ),
    ).toBeNull();
    for (let attempt = 0; attempt < 2; attempt++) {
      expect(
        await transaction((c) => verifyWorkspace(c, issuer, subject, email)),
      ).toBe(true);
    }
    expect(
      (
        await db.query(
          "select 1 from owner_seats s join principals p on p.id=s.principal join staff a on p.issuer=a.issuer and p.subject=a.subject where a.role='administrator' and a.active and p.subject=$1",
          [subject],
        )
      ).rowCount,
    ).toBe(1);
    expect(
      await transaction((c) => verifyWorkspace(c, issuer, randomUUID(), email)),
    ).toBe(false);
  });
  it.each([
    "Declined",
    "Revoked",
    "Expired",
    "Failed",
    "Provisioning",
    "Pending",
    "Suspended",
  ])("V22-04/05 %s grants neither workspace", async (state) => {
    const { verifyWorkspace } = await import("../workspaces/enroll");
    const issuer = "https://enrol.example.invalid",
      subject = randomUUID(),
      email = subject + "@example.invalid";
    const db = database();
    for (const area of ["cms", "mail"]) {
      const input = [
        area,
        issuer,
        email,
        state === "Expired" ? "Invited" : state,
        state === "Expired" ? "-1 day" : "1 day",
      ];
      const sql =
        "insert into access_requests(workspace,issuer,email,name,department,responsibility,approved,state,expires) values($1,$2,$3,'New starter','Field','Technician','editor',$4,now()+$5::interval) on conflict do nothing";
      await db.query(sql, input);
      if (state === "Pending")
        expect((await db.query(sql, input)).rowCount).toBe(0);
    }
    await transaction((c) => verifyWorkspace(c, issuer, subject, email));
    expect(
      (
        await db.query(
          "select 1 from staff where subject=$1 union all select 1 from delegations d join principals p on p.id=d.principal where p.subject=$1",
          [subject],
        )
      ).rowCount,
    ).toBe(0);
  });
  afterAll(async () => {
    if (url) await database().end();
  });
});
