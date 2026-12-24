import { configuration } from "../../src/lib/activation";
import { runWorker } from "../../src/cms/worker";
import { database } from "../../src/db/connect";
async function run() {
  do {
    try {
      const n = await runWorker();
      if (n || !process.argv.includes("--watch")) console.log("Processed", n);
    } catch {
      console.error(
        "Worker unavailable. Check routing, database and credentials.",
      );
      if (!process.argv.includes("--watch")) process.exitCode = 1;
    }
    if (!process.argv.includes("--watch")) break;
    await new Promise((resolve) =>
      setTimeout(
        resolve,
        configuration().local && process.env.VSGH_OWNER_DEMO === "1"
          ? 3000
          : 30000,
      ),
    );
  } while (true);
}
run().finally(() => process.env.DATABASE_URL && database().end());
