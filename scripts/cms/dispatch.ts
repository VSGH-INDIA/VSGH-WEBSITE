import { dispatch } from "../../src/cms/enquiries";
import { deliverContactEnquiry } from "../../src/lib/contact-enquiry";
import { database } from "../../src/db/connect";
async function run() {
  for (let i = 0; i < 25; i++) {
    const result = await dispatch(deliverContactEnquiry);
    console.log(result);
    if (result === "EMPTY") break;
  }
}
run().finally(() => database().end());
