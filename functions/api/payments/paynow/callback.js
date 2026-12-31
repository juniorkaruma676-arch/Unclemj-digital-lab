import { json, fail, validPaynowHash, money } from "../../../_lib/core.js";
function readBody(request) { return request.text().then(t=>new URLSearchParams(t)); }
async function applyPaid(env,code,amount,reference) {
  const order=await env.DB.prepare("SELECT * FROM orders WHERE order_code=?").bind(code).first();
  if(!order) return false;
  const payment=await env.DB.prepare("SELECT id,amount,status FROM payments WHERE order_code=? AND provider='paynow' ORDER BY id DESC LIMIT 1").bind(code).first();
  if(!payment || Math.abs(Number(payment.amount)-Number(amount))>0.02) return false;
  if(payment.status==="paid") return true;
  if(payment.status!=="pending") return false;
  const purpose=String(reference||"").toUpperCase().endsWith("-BAL") ? "balance" : "deposit";
  await env.DB.prepare("UPDATE payments SET status='paid',updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(payment.id).run();
  if(purpose==="balance" || Number(order.balance_due)<=0) {
    await env.DB.prepare("UPDATE orders SET due_now=0,balance_due=0,payment_status='paid',milestone_status='Balance Paid (100%)',updated_at=CURRENT_TIMESTAMP WHERE order_code=?").bind(code).run();
  } else {
    await env.DB.prepare("UPDATE orders SET due_now=0,payment_status='deposit_paid',milestone_status='50% Deposit Paid',updated_at=CURRENT_TIMESTAMP WHERE order_code=?").bind(code).run();
  }
  await env.DB.prepare("INSERT INTO audit_log(actor,action,entity_type,entity_id,details_json) VALUES(?,?,?,?,?)")
    .bind("Paynow","payment_verified","order",code,JSON.stringify({amount:money(amount),purpose})).run();
  return true;
}
export async function onRequestPost({request,env}) {
  if(!env.PAYNOW_INTEGRATION_KEY) return fail("Paynow callback verification is not configured.",503,"PAYNOW_NOT_CONFIGURED");
  const data=await readBody(request);
  if(!(await validPaynowHash(data,env.PAYNOW_INTEGRATION_KEY))) return fail("Invalid Paynow signature.",401,"INVALID_SIGNATURE");
  const reference=data.get("reference")||"";
  const code=reference.replace(/-(DEP|BAL)$/i,"").toUpperCase();
  const status=(data.get([...data.keys()].find(k=>k.toLowerCase()==="status")||"status")||"").toLowerCase();
  if(status==="paid") {
    const amount=Number(data.get("amount")||data.get("amount_paid")||0);
    if(!await applyPaid(env,code,amount,reference)) return fail("Payment did not match an outstanding order amount.",409,"PAYMENT_MISMATCH");
  } else {
    await env.DB.prepare("UPDATE payments SET status=?,updated_at=CURRENT_TIMESTAMP WHERE order_code=? AND status='pending'")
      .bind(status||"unconfirmed",code).run();
  }
  return new Response("OK",{status:200,headers:{"content-type":"text/plain","cache-control":"no-store"}});
}