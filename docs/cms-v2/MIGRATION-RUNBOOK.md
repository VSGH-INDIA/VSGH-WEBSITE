# Content migration and release recovery

> Historical 2.0 record. Keep the approved snapshot protected. Use the [2.1 release index](../v2.1/README.md) for current activation, permissions, verification and recovery instructions.

The development snapshot from the authenticated production dataset export contains one published partner, one image and zero drafts. The application also supplied 35 code-backed baseline revisions. The former homepage is preserved as an archived revision. Evidence records normalized partner parity and source-byte checksums. The private source archive lives outside Git.

1. Record the source project, dataset, time, revision and baseline commit. Use an authorized export credential and the archived CLI to export the dataset with assets to restricted storage. Restrict the directory and archive to the operator. Keep an independent backup and document its custodian.
2. Provision a separate target database. Run `npm run cms:migrate`, then `npm run cms:seed` for the inventory and `npm run cms:seed -- --apply` for baseline content plus proposed drafts.
3. Run `npm run cms:import -- /protected/source.tar.gz` for a read-only inventory. Run again with `--apply` against staging. Reapply the same archive and confirm zero additions. The importer rejects changed source hashes and keeps unknown document shapes and drafts in private migration records.
4. Run `npm run cms:reconcile -- /protected/source.tar.gz`. Inspect the counts, raw field parity, media hash and normalized public logo/profile. Review every unmapped type or revision delta with a content owner. The supplied snapshot needed zero exception dispositions. Compare all baseline URLs and prior corporate sections.
5. Before a production promotion agree an editorial freeze, take a fresh source and target backup, compare manifests and changed/deleted IDs, reconcile reviewed deltas, and verify stage against the candidate. An import conflict requires an explicit field-level merge. Obtain sign-off on any removal and all service/legal copy.
6. Retain the prior code deployment, database and legacy export. On failure pause publication and intake as appropriate, record the affected interval, and return traffic to the approved previous deployment. Reconcile enquiries received during that interval before reopening. Restore into an isolated target first. Keep the source dataset available through the agreed rollback period. Decommissioning requires a separate decision.

[Snapshot reconciliation](../qa/v2-evidence/migration.json) · [Route comparison](../implementation/VSGH-WEB-V2-ROUTE-MIGRATION-MATRIX.md)
