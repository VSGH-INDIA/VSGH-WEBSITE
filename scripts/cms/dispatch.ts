import { runWorker } from "../../src/cms/worker";
import { database } from "../../src/db/connect";
async function run() {
  do {
    try {
      console.log("Processed", await runWorker());
    } catch {
      console.error(
        "Worker unavailable. Check routing, database and credentials.",
      );
      if (!process.argv.includes("--watch")) process.exitCode = 1;
    }
    if (!process.argv.includes("--watch")) break;
    await new Promise((resolve) => setTimeout(resolve, 30000));
  } while (true);
}
run().finally(() => process.env.DATABASE_URL && database().end());
