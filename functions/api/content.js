import { json } from "../_lib/core.js";
const DEFAULT_CONTENT={
  faq: JSON.stringify([
    {q:"How does the 50% deposit work?",a:"Project services begin after a 50% deposit. The remaining balance is due when the project is ready for final review. Instant fixed services, MOREAI plans and virtual-number requests are payable upfront."},
    {q:"Which payment methods do you accept?",a:"Available arrangements include Paynow and Zimbabwe mobile money, cards, bank transfer, remittance and approved digital assets. Payment instructions are confirmed for each order."},
    {q:"How do I track my project?",a:"Use your UMJ order reference on the public order tracker to see the current milestone and outstanding amount."},
    {q:"How do virtual-number requests work?",a:"Requests are subject to country, platform and supplier availability, identity checks where required and lawful use. Do not use numbers for fraud, spam or account abuse."}
  ]),
  terms:"Orders are subject to written scope confirmation, availability, and payment. Project milestones and delivery windows are estimates until the start date is confirmed.",
  privacy:"Contact and order details are used to process requests, provide support, and maintain project records. Do not submit sensitive payment credentials in notes or chat.",
  refund:"Project deposits fund scheduled work and are not automatically refundable once work has started. Contact support promptly to discuss an unstarted order or a scope dispute.",
  acceptableUse:"Virtual numbers and automation services must be used lawfully and in compliance with platform terms. Fraud, impersonation, spam, harassment and evasion of security controls are prohibited."
};
export async function onRequestGet({env}) {
  const rows=await env.DB.prepare("SELECT content_key,body FROM site_content").all();
  const content={...DEFAULT_CONTENT};
  for(const row of rows.results||[]) content[row.content_key]=row.body;
  return json({ok:true,content});
}