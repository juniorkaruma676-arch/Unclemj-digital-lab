import { json, fail, bodyJson, cleanText, requireAdmin, assertSameOrigin } from "../../_lib/core.js";
import { ensureCatalog } from "../../_lib/catalog.js";
export async function onRequestGet({request,env}) {
  const admin=await requireAdmin(request,env);
  if(!admin) return fail("Administrator access is required.",403,"ADMIN_REQUIRED");
  await ensureCatalog(env);
  const result=await env.DB.prepare("SELECT id,name,category,price,turnaround,upfront,active FROM services ORDER BY category,name").all();
  return json({ok:true,services:result.results||[]});
}
export async function onRequestPut({request,env}) {
  try {
    assertSameOrigin(request);
    const admin=await requireAdmin(request,env);
    if(!admin) return fail("Administrator access is required.",403,"ADMIN_REQUIRED");
    const input=await bodyJson(request,8000);
    const id=cleanText(input.id,80);
    const name=cleanText(input.name,120);
    const category=cleanText(input.category,80);
    const price=Number(input.price);
    const turnaround=cleanText(input.turnaround,80);
    const upfront=input.upfront===true || input.upfront===1 ? 1 : 0;
    const active=input.active===false || input.active===0 ? 0 : 1;
    if(!/^[a-z0-9-]{2,80}$/.test(id)||name.length<2||category.length<2||!Number.isFinite(price)||price<0||price>100000) return fail("Provide a valid service ID, name, category and price.",422,"VALIDATION_ERROR");
    const payload={id,name,category,price,turnaround,upfront,active};
    await env.DB.prepare("INSERT INTO services(id,name,category,price,turnaround,upfront,active,payload_json) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,category=excluded.category,price=excluded.price,turnaround=excluded.turnaround,upfront=excluded.upfront,active=excluded.active,payload_json=excluded.payload_json,updated_at=CURRENT_TIMESTAMP")
      .bind(id,name,category,price,turnaround,upfront,active,JSON.stringify(payload)).run();
    await env.DB.prepare("INSERT INTO audit_log(actor,action,entity_type,entity_id,details_json) VALUES(?,?,?,?,?)")
      .bind(admin.email,"catalog_updated","service",id,JSON.stringify(payload)).run();
    return json({ok:true,service:payload});
  } catch(err) { return fail(err.message||"Unable to save service.",400,"CATALOG_SAVE_FAILED"); }
}