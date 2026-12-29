import { database, transaction } from "../../src/db/connect";
import { configuration } from "../../src/lib/activation";
import { departments, address } from "../../src/workspaces/registry";
import assert from "node:assert/strict";
async function run() {
  const { issuer } = await import("./config.mjs");
  assert(
    configuration().local &&
      process.env.OIDC_ISSUER === issuer &&
      process.env.LOCAL_CAPTURE === "true" &&
      new URL(process.env.DATABASE_URL!).pathname === "/owner22_demo_v2",
  );
  await transaction(async (c) => {
    await c.query(
      "insert into outbox(event_kind,event_key,service_target,state,failure) values('TEST','demo-recovery-22','notifications','FAILED','Demo drill · simulated outage before submission. Verify no provider reference, then queue the checked event.') on conflict do nothing",
    );
    if (
      (await c.query("select 1 from operations where key='demo-mail'")).rowCount
    )
      return;
    await c.query(
      "insert into principals(issuer,subject,name,email) select issuer,subject,display_name,work_email from staff on conflict do nothing",
    );
    for (const [s, name] of [
      ["sales", "Pia Thomas"],
      ["hr", "Asha Roy"],
      ["mailadmin", "Manu Suri"],
      ["reserve", "Neel Das"],
    ])
      await c.query(
        "insert into principals(issuer,subject,name,email,mail_admin) values($1,$2,$3,$4,$5)",
        [issuer, s, name, s + "@example.invalid", s === "mailadmin"],
      );
    for (const [i, s] of ["administrator", "second", "third"].entries())
      await c.query(
        "insert into owner_seats select $1,id from principals where subject=$2",
        [i + 1, s],
      );
    const leads = (
      await c.query(
        "select id from enquiries where employee is null order by created_at",
      )
    ).rows;
    for (const [box, name] of Object.entries(departments)) {
      await c.query("insert into mailboxes values($1,$2,$3,$4,$1,'Active')", [
        box,
        name,
        address(box),
        name + " team · VSGH India",
      ]);
      await c.query(
        "insert into delegations select p.id,$1,true,true,now(),'Local simulation' from principals p left join owner_seats s on p.id=s.principal where s.seat is not null or (p.subject in ('sales','employee-a') and $1='sales') or (p.subject='hr' and $1='careers')",
        [box],
      );
      const subjects = {
        sales: [
          "Wireless coverage for the warehouse",
          "Floor plan for the site survey",
          "Request for a revised quotation",
        ],
        info: ["Partnership discussion", "Office visit next week"],
        careers: ["Application for network engineer", "Interview availability"],
        engineering: ["Cabinet handover", "Switch configuration review"],
        nayak: ["Board meeting schedule", "Quarterly operations review"],
      }[box]!;
      for (const [i, title] of [
        ...subjects,
        "Follow-up from our meeting",
        "Thank you for your time",
      ].entries()) {
        const out = i >= subjects.length,
          from = "rhea@example.invalid";
        await c.query(
          "insert into local_letters(box,folder,thread,sender,recipients,subject,body,unread,flagged,files,lead,created_at) values($1,$2,gen_random_uuid()::text,$3,$4,$5,$6,$7,$8,$9,$10,now()-($11::int * interval '3 hours'))",
          [
            box,
            out ? (i === subjects.length ? "Drafts" : "Sent") : "Inbox",
            out ? address(box) : from,
            [out ? from : address(box)],
            title,
            out
              ? "Thank you for the discussion. I will share the next steps shortly."
              : box === "sales"
                ? "Hello team,\n\nCan we schedule a walkthrough on Thursday? We have two floors and 48 workstations. I’ve attached the site notes for your review.\n\nRegards,\nRhea"
                : "Hello team,\n\nCould you confirm a convenient time to discuss " +
                  title.toLowerCase() +
                  " this week?\n\nRegards,\nRhea",
            !out,
            i === 1,
            JSON.stringify(
              i === 0
                ? [
                    {
                      name: "notes.txt",
                      type: "text/plain",
                      data: Buffer.from(
                        "Demonstration notes for " + name,
                      ).toString("base64"),
                    },
                  ]
                : [],
            ),
            box === "sales" && i === 0 ? leads[0]?.id : null,
            i,
          ],
        );
      }
    }
    await c.query(
      "insert into service_senders values('notifications','VSGH India · Staff operations',true,'Local only'),('enquiries','VSGH India · Customer care',true,'Local only')",
    );
    await c.query(
      "insert into access_requests(issuer,email,name,department,responsibility,workspace,state,approved) values($1,'alex@example.invalid','Alex K','Projects','Edit services','cms','Invited','editor')",
      [issuer],
    );
    await c.query(
      "insert into operations(key,status) values('demo-mail','Local')",
    );
  });
}
run().finally(() => database().end());
