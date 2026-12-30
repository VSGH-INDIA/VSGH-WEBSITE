import { database, transaction } from "../../src/db/connect";
import { contactEnquirySchema } from "../../src/lib/contact-validation";
import { configuration } from "../../src/lib/activation";
import { receive } from "../../src/cms/enquiries";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
async function seed() {
  const { accounts, issuer } = await import("./config.mjs");
  assert(
    configuration().local &&
      process.env.VSGH_OWNER_DEMO === "1" &&
      process.env.OIDC_ISSUER === issuer &&
      process.env.LOCAL_CAPTURE === "true" &&
      !process.env.RESEND_API_KEY &&
      new URL(process.env.DATABASE_URL!).pathname === "/owner22_demo_v2",
  );
  const people: Record<string, string> = {};
  const leads = [
    [
      "Orchid Looms",
      "Nisha Varma",
      "Coimbatore",
      "enterprise-wireless",
      "Survey two weaving halls and plan roaming for 80 handheld scanners.",
    ],
    [
      "Prism Cartons",
      "Amar Roy",
      "Pune",
      "structured-cabling",
      "Quote 64 new copper outlets and a labelled cabinet layout for our packing unit.",
    ],
    [
      "Lumen Orchard Studios",
      "Arjun Bose",
      "Bengaluru",
      "network-security",
      "Separate the editing suites, render workstations and guest network.",
    ],
    [
      "Aranya Learning Labs",
      "Hema Rao",
      "Mysuru",
      "lan-wan",
      "Connect our two teaching centres and review failover options before the next term.",
    ],
    [
      "Kitewheel Logistics",
      "Neha Paul",
      "Kochi",
      "fibre-optic-solutions",
      "Survey a 320 metre backbone route between the warehouse and sorting hall.",
    ],
    [
      "Silverfern Workshop",
      "Dev Jain",
      "Chennai",
      "it-infrastructure",
      "Please quote for rack layout and patching in a new engineering office.",
    ],
    [
      "North Pier Ceramics",
      "Mira Das",
      "Surat",
      "enterprise-wireless",
      "Check Wi-Fi coverage and scanner roaming across the new stock floor.",
    ],
  ];
  const refs: string[] = [];
  for (const [
    i,
    [organization, name, city, slug, message],
  ] of leads.entries()) {
    refs.push(
      await receive(
        contactEnquirySchema.parse({
          organization,
          name,
          email: "contact" + i + "@example.invalid",
          country: "India",
          enquiryType: i % 2 ? "network-rfq" : "network-site-survey",
          sourcePath: "/it-solutions/" + slug,
          message,
          consent: true,
          formStartedAt: Date.now() - 3000,
          requestKey: "d2300000-0000-4000-8000-00000000000" + i,
          project: {
            city,
            service: slug,
            facility: i < 2 ? "Manufacturing" : "Office",
            scale: "26–100",
            sites: "Single site",
            installation: "Existing installation",
            timeline: "Within 6 weeks",
            phone: "",
          },
        }),
      ),
    );
  }
  await transaction(async (c) => {
    for (const [subject, [name, , role]] of Object.entries(accounts))
      if (role) {
        people[subject] = (
          await c.query(
            "insert into staff(issuer,subject,display_name,role,work_email,verified_at) values($1,$2,$3,$4,$5,now()) returning id",
            [issuer, subject, name, role, subject + "@example.invalid"],
          )
        ).rows[0].id;
      }
    for (const [i, ref] of refs.entries()) {
      if (i >= 5) continue;
      const owner =
        people[
          [
            "employee-a",
            "employee-b",
            "administrator",
            "employee-a",
            "employee-b",
          ][i]!
        ];
      const status = ["WON", "WON", "QUALIFIED", "CONTACTED", "ASSIGNED"][i];
      await c.query(
        "update enquiries set employee=$2,status=$3,follow_up=case when $4::int<2 then null else (now() at time zone 'Asia/Kolkata')::date+($4::int-3) end where id=$1",
        [ref, owner, status, i],
      );
      await c.query(
        "insert into enquiry_events(enquiry_id,actor,action,new_owner,note,due) select id,'Local demo',status,employee,$2,follow_up from enquiries where id=$1",
        [
          ref,
          i < 2
            ? "Scope agreed for the first phase."
            : "Call the facilities lead to agree site access.",
        ],
      );
      await c.query(
        "insert into outbox(enquiry_id,event_kind,employee,event_key) values($1,'ASSIGNMENT',$2,$3)",
        [ref, owner, "demo-assignment:" + ref],
      );
      if (i > 1) continue;
      const tenant = randomUUID(),
        ticket = randomUUID();
      await c.query("insert into tenants(id,name,contact) values($1,$2,$3)", [
        tenant,
        leads[i]![0],
        leads[i]![1],
      ]);
      await c.query(
        "insert into memberships(issuer,subject,tenant_id,manager) values($1,$2,$3,$4)",
        [issuer, i ? "outsider" : "customer", tenant, i === 0],
      );
      await c.query(
        "insert into customer_projects(tenant_id,title,summary,lead,owner_id,stage,milestones,next_step,starts,ends) values($1,$2,$3,$4,$5,'ACTIVE',$6,$7,current_date-12,current_date+30)",
        [
          tenant,
          i ? "Packing floor cabling" : "Weaving hall Wi-Fi",
          leads[i]![4],
          ref,
          owner,
          [
            "Site survey complete",
            i ? "Cable routes agreed" : "Coverage map approved",
          ],
          i
            ? "Schedule cabinet installation"
            : "Check roaming during shift change",
        ],
      );
      await c.query(
        "insert into agreements(tenant_id,tier,starts,ends,renewal,visits,owner_id) values($1,$2,current_date-312,current_date+53,current_date+22,$3,$4)",
        [
          tenant,
          i ? "Cabling inspections" : "Wireless maintenance",
          [
            i
              ? "Checked patch labels and rack access"
              : "Walked both halls with the shift supervisor",
          ],
          owner,
        ],
      );
      await c.query(
        "insert into tickets(id,tenant_id,title,category,status,priority,owner_id) values($1,$2,$3,'Support',$4,$5,$6)",
        [
          ticket,
          tenant,
          i
            ? "Cabinet labels missing in aisle 3"
            : "Scanner drops near loading bay",
          i ? "OPEN" : "IN_PROGRESS",
          i ? "NORMAL" : "HIGH",
          owner,
        ],
      );
      await c.query(
        "insert into ticket_messages(ticket_id,tenant_id,actor,body,internal) values($1,$2,'Customer',$3,false),($1,$2,'Service desk','Check technician availability before confirming the visit.',true)",
        [
          ticket,
          tenant,
          i
            ? "Please confirm the updated port list."
            : "Two devices lose signal when crossing the bay doors.",
        ],
      );
      await c.query(
        "insert into outbox(ticket_id,event_kind,employee,event_key) values($1,'TICKET',$2,$3)",
        [ticket, owner, "demo-ticket:" + ticket],
      );
    }
    await c.query(
      "insert into operations(key,status) values('demo-seed','Fictional records')",
    );
  });
}
seed().finally(() => database().end());
