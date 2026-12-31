import { json } from "../_lib/core.js";
const DEFAULT_CONTENT={
  faq: JSON.stringify([
    {q:"How does the 50% deposit work?",a:"Project services begin after a 50% deposit. The remaining balance is due when the project is ready for final review. Instant fixed services, MOREAI plans and virtual-number requests are payable upfront."},
    {q:"Which payment methods do you accept?",a:"Paynow online checkout is awaiting merchant credentials and will remain unavailable until tested. Contact our team for verified instructions for other methods. Never send card numbers, passwords or wallet seed phrases through chat."},
    {q:"How do I track my project?",a:"Use your UMJ order reference on the public order tracker to see the current milestone and outstanding amount."},
    {q:"How do virtual-number requests work?",a:"Requests are subject to country and platform availability, supplier checks and lawful-use requirements. The supported service and final price are confirmed before payment. Numbers must not be used for fraud, spam, impersonation or account abuse."}
  ]),
  terms:"Services are supplied according to written scope, quote, agreed milestones and confirmed availability. Delivery estimates are not guaranteed dates until confirmed in writing. Additional work outside the agreed scope may require a revised quote.",
  privacy:"Contact and order details are used to process requests, provide support, and maintain project records. Do not submit sensitive payment credentials in notes or chat.",
  refund:"Project services generally require a 50% deposit before work begins and a 50% balance on final review. Fixed-price instant services are paid in full upfront. Refund eligibility depends on work already completed, third-party costs and the agreed scope. Revision rounds and exclusions are set out in the written quote.",
  acceptableUse:"Virtual numbers and automation services must be used lawfully and in compliance with platform terms. Fraud, impersonation, spam, harassment and evasion of security controls are prohibited."
};
export async function onRequestGet({env}) {
  const rows=await env.DB.prepare("SELECT content_key,body FROM site_content").all();
  const content={...DEFAULT_CONTENT};
  for(const row of rows.results||[]) content[row.content_key]=row.body;
  return json({ok:true,content});
}