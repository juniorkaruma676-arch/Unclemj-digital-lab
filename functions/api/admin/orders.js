import { json, fail, bodyJson, cleanText, requireAdmin, assertSameOrigin } from "../../_lib/core.js";
const statuses=["Pending Deposit","50% Deposit Paid","In Progress","Ready for Review","Balance Paid (100%)","Delivered","Awaiting Info","Declined"];
export async function onRequestGet({request,env}) {
  const admin=await requireAdmin(request,env);
  if(!admin) return fail("Administrator access is required.",403,"ADMIN_REQUIRED");
  const result=await env.DB.prepare("SELECT * FROM orders ORDER BY created_at DESC LIMIT 300").all();
  return json({ok:true,orders:(result.results||[]).map(o=>({...o,items:JSON.parse(o.items_json)}))});
}
export async function onRequestPatch({request,env}) {
  try {
    assertSameOrigin(request);
    const admin=await requireAdmin(request,env);
    if(!admin) return fail("Administrator access is required.",403,"ADMIN_REQUIRED");
    const input=await bodyJson(request,6000);
    const code=cleanText(input.orderCode,30).toUpperCase();
    const status=cleanText(input.status,40);
    if(!/^UMJ-20\d{2}-\d{4}$/.test(code) || !statuses.includes(status)) return fail("Invalid order reference or milestone status.",422,"VALIDATION_ERROR");
    const existing=await env.DB.prepare("SELECT order_code FROM orders WHERE order_code=?").bind(code).first();
    if(!existing) return fail("Order not found.",404,"ORDER_NOT_FOUND");
    const start=cleanText(input.startDate,20)||null;
    const complete=cleanText(input.completionDate,20)||null;
    const duration=cleanText(input.duration,80)||null;
    if(start && !/^\d{4}-\d{2}-\d{2}$/.test(start)) return fail("Start date must be YYYY-MM-DD.",422,"INVALID_DATE");
    if(complete && !/^\d{4}-\d{2}-\d{2}$/.test(complete)) return fail("Completion date must be YYYY-MM-DD.",422,"INVALID_DATE");
    let extra="";
    if(status==="50% Deposit Paid") extra=",due_now=0,payment_status='deposit_paid'";
    if(status==="Balance Paid (100%)" || status==="Delivered") extra=",due_now=0,balance_due=0,payment_status='paid'";
    await env.DB.prepare("UPDATE orders SET milestone_status=?,start_date=COALESCE(?,start_date),completion_date=COALESCE(?,completion_date),duration=COALESCE(?,duration),updated_at=CURRENT_TIMESTAMP"+extra+" WHERE order_code=?")
      .bind(status,start,complete,duration,code).run();
    await env.DB.prepare("INSERT INTO audit_log(actor,action,entity_type,entity_id,details_json) VALUES(?,?,?,?,?)")
      .bind(admin.email,"milestone_updated","order",code,JSON.stringify({status,start,complete,duration})).run();
    return json({ok:true,orderCode:code,status});
  } catch(err) { return fail(err.message||"Unable to update order.",400,"ORDER_UPDATE_FAILED"); }
}