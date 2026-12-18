import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { database } from "../db/connect";
import { edit } from "./editorial";
import { networkHome } from "../content/network";
import { receive, dispatch } from "./enquiries";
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
        return { ok: true };
      }),
      dispatch(async () => {
        calls++;
        return { ok: true };
      }),
    ]);
    expect(result.sort()).toEqual(["DELIVERED", "EMPTY"]);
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
  afterAll(async () => {
    if (url) await database().end();
  });
});
