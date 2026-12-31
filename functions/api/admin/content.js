import { json, fail, bodyJson, cleanText, requireAdmin, assertSameOrigin } from "../../_lib/core.js";
const allowed=["faq","terms","privacy","refund","acceptableUse","credits"];
export async function onRequestPut({request,env}) {
  try {
    assertSameOrigin(request);
    const admin=await requireAdmin(request,env);
    if(!admin) return fail("Administrator access is required.",403,"ADMIN_REQUIRED");
    const input=await bodyJson(request,12000);
    const key=cleanText(input.key,40);
    const body=String(input.body||"").slice(0,10000);
    if(!allowed.includes(key)||body.length<2) return fail("Invalid content key or empty content.",422,"VALIDATION_ERROR");
    await env.DB.prepare("INSERT INTO site_content(content_key,body) VALUES(?,?) ON CONFLICT(content_key) DO UPDATE SET body=excluded.body,updated_at=CURRENT_TIMESTAMP").bind(key,body).run();
    return json({ok:true,key});
  } catch(err) { return fail(err.message||"Unable to save page content.",400,"CONTENT_SAVE_FAILED"); }
}