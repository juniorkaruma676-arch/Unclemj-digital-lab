import { json, fail, bodyJson, cleanText, currentUser, assertSameOrigin, paynowHash, validPaynowHash } from "../../_lib/core.js";
function getValue(data,key) { const k=[...data.keys()].find(x=>x.toLowerCase()===key.toLowerCase()); return k ? data.get(k) : ""; }
function safePaynowUrl(value) {
  try {
    const u=new URL(value);
    const host=/(^|\\.)paynow\\.co\\.zw$/i.test(u.hostname);
    const secure=u.protocol==="https:" || (u.protocol==="http:" && u.port==="7106");
    return host && secure ? u.toString() : "";
  } catch { return ""; }
}
export async function onRequestPost({request,env}) {
  try {
    assertSameOrigin(request);
    if(!env.PAYNOW_INTEGRATION_ID || !env.PAYNOW_INTEGRATION_KEY) return fail("Paynow is not configured yet. Your order is saved as unpaid; contact support for payment arrangements.",503,"PAYNOW_NOT_CONFIGURED");
    const input=await bodyJson(request,4000);
    const code=cleanText(input.orderCode,30).toUpperCase();
    const purpose=input.purpose==="balance" ? "balance" : "deposit";
    const order=await env.DB.prepare("SELECT * FROM orders WHERE order_code=?").bind(code).first();
    if(!order) return fail("Order not found.",404,"ORDER_NOT_FOUND");
    const user=await currentUser(request,env);
    if(order.user_id && (!user || (user.id!==order.user_id && user.role!=="admin"))) return fail("You do not have permission to pay this order.",403,"FORBIDDEN");
    const amount=purpose==="balance" ? Number(order.balance_due) : Number(order.due_now);
    if(amount<=0) return fail("There is no outstanding amount for this payment stage.",409,"NO_AMOUNT_DUE");
    const origin=new URL(request.url).origin;
    const values=new URLSearchParams();
    values.set("id",String(env.PAYNOW_INTEGRATION_ID));
    values.set("reference",code+(purpose==="balance"?"-BAL":"-DEP"));
    values.set("amount",amount.toFixed(2));
    values.set("additionalinfo",`UNCLE MJ DIGITAL LAB ${purpose} for ${code}`);
    values.set("returnurl",origin+`/track.html?code=${encodeURIComponent(code)}`);
    values.set("resulturl",origin+`/api/payments/paynow/callback`);
    if(order.customer_email) values.set("authemail",order.customer_email);
    values.set("authname",order.customer_name);
    values.set("status","Message");
    values.set("hash",await paynowHash(values,env.PAYNOW_INTEGRATION_KEY));
    const endpoint=env.PAYNOW_API_BASE || "https://www.paynow.co.zw/interface/initiatetransaction";
    const response=await fetch(endpoint,{method:"POST",headers:{"content-type":"application/x-www-form-urlencoded"},body:values.toString()});
    const responseText=await response.text();
    const responseValues=new URLSearchParams(responseText);
    if(!response.ok || !(await validPaynowHash(responseValues,env.PAYNOW_INTEGRATION_KEY))) return fail("Paynow could not verify the payment session. No payment was recorded.",502,"PAYNOW_RESPONSE_INVALID");
    const status=getValue(responseValues,"status");
    if(status.toLowerCase()!=="ok") return fail(cleanText(getValue(responseValues,"error")||"Paynow did not accept the payment request.",250),502,"PAYNOW_INIT_FAILED");
    const browserUrl=safePollUrl(getValue(responseValues,"browserurl").replace("www.paynow.co.zw:7106","www.paynow.co.zw")) || (()=>{try{const u=new URL(getValue(responseValues,"browserurl"));return u.protocol==="https:" && /(^|\.)paynow\.co\.zw$/i.test(u.hostname)?u.toString():""}catch{return ""}})();
    const pollUrl=safePollUrl(getValue(responseValues,"pollurl"));
    if(!browserUrl || !pollUrl) return fail("Paynow returned an invalid checkout URL.",502,"PAYNOW_URL_INVALID");
    await env.DB.prepare("INSERT INTO payments(order_code,provider,provider_reference,amount,status,poll_url) VALUES(?,?,?,?,?,?)")
      .bind(code,"paynow",getValue(responseValues,"paynowreference")||code,amount,"pending",pollUrl).run();
    await env.DB.prepare("UPDATE orders SET paynow_poll_url=?,payment_method='Paynow',updated_at=CURRENT_TIMESTAMP WHERE order_code=?").bind(pollUrl,code).run();
    return json({ok:true,paymentUrl:browserUrl,amount,currency:order.currency,purpose,status:"pending"});
  } catch(err) {
    return fail(err.message||"Unable to start Paynow checkout.",400,"PAYMENT_START_FAILED");
  }
}