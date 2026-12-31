import { json, fail, currentUser, validPaynowHash } from "../../../_lib/core.js";
function safePollUrl(value) {
  try {
    const u=new URL(value);
    const host=/(^|\.)paynow\.co\.zw$/i.test(u.hostname);
    const allowed=u.protocol==="https:" || (u.protocol==="http:" && u.port==="7106");
    return host && allowed ? u.toString() : "";
  } catch { return ""; }
}
export async function onRequestGet({request,env}) {
  if(!env.PAYNOW_INTEGRATION_KEY) return fail("Paynow status checking is not configured.",503,"PAYNOW_NOT_CONFIGURED");
  const code=(new URL(request.url).searchParams.get("code")||"").toUpperCase();
  const order=await env.DB.prepare("SELECT * FROM orders WHERE order_code=?").bind(code).first();
  if(!order) return fail("Order not found.",404,"ORDER_NOT_FOUND");
  const user=await currentUser(request,env);
  if(order.user_id && (!user || (user.id!==order.user_id && user.role!=="admin"))) return fail("You do not have permission to view this payment.",403,"FORBIDDEN");
  const payment=await env.DB.prepare("SELECT * FROM payments WHERE order_code=? AND status='pending' ORDER BY id DESC LIMIT 1").bind(code).first();
  if(!payment || !payment.poll_url) return json({ok:true,paymentStatus:order.payment_status,milestoneStatus:order.milestone_status});
  const pollUrl=safePollUrl(payment.poll_url);
  if(!pollUrl) return fail("Stored Paynow poll URL is invalid.",502,"INVALID_POLL_URL");
  const response=await fetch(pollUrl,{method:"GET"});
  const values=new URLSearchParams(await response.text());
  if(!response.ok || !(await validPaynowHash(values,env.PAYNOW_INTEGRATION_KEY))) return fail("Paynow status response could not be verified.",502,"PAYNOW_STATUS_INVALID");
  const status=(values.get([...values.keys()].find(k=>k.toLowerCase()==="status")||"status")||"").toLowerCase();
  if(status==="paid") {
    const ref=values.get([...values.keys()].find(k=>k.toLowerCase()==="reference")||"reference")||code+"-DEP";
    const amount=Number(values.get([...values.keys()].find(k=>k.toLowerCase()==="amount")||"amount")||0);
    if(!Number.isFinite(amount) || Math.abs(amount-Number(payment.amount))>0.02) return fail("Paynow confirmed an amount that does not match this pending order payment.",409,"PAYMENT_AMOUNT_MISMATCH");
    await env.DB.prepare("UPDATE payments SET status='paid',updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(payment.id).run();
    if(ref.toUpperCase().endsWith("-BAL") || Number(order.balance_due)<=0) {
      await env.DB.prepare("UPDATE orders SET due_now=0,balance_due=0,payment_status='paid',milestone_status='Balance Paid (100%)',updated_at=CURRENT_TIMESTAMP WHERE order_code=?").bind(code).run();
    } else {
      await env.DB.prepare("UPDATE orders SET due_now=0,payment_status='deposit_paid',milestone_status='50% Deposit Paid',updated_at=CURRENT_TIMESTAMP WHERE order_code=?").bind(code).run();
    }
    await env.DB.prepare("INSERT INTO audit_log(actor,action,entity_type,entity_id,details_json) VALUES(?,?,?,?,?)").bind("Paynow","payment_verified","order",code,JSON.stringify({amount,status})).run();
  }
  const fresh=await env.DB.prepare("SELECT payment_status,milestone_status,due_now,balance_due FROM orders WHERE order_code=?").bind(code).first();
  return json({ok:true,paynowStatus:status,paymentStatus:fresh.payment_status,milestoneStatus:fresh.milestone_status,dueNow:fresh.due_now,balanceDue:fresh.balance_due});
}