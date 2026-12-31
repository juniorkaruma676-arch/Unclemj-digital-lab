import { json, fail, bodyJson, assertSameOrigin } from "../_lib/core.js";
export async function onRequestGet({env}) {
  const rows=await env.DB.prepare("SELECT id,title,type,content,placement,starts_at,ends_at,pinned FROM ads WHERE status='active' AND (starts_at IS NULL OR starts_at<=datetime('now')) AND (ends_at IS NULL OR ends_at>=datetime('now')) ORDER BY pinned DESC,created_at DESC LIMIT 50").all();
  return json({ok:true,ads:rows.results||[]});
}
export async function onRequestPost({request,env}) {
  try {
    assertSameOrigin(request);
    const input=await bodyJson(request,3000);
    const id=Number(input.id);
    const type=input.event==="click"?"click":"impression";
    if(!Number.isInteger(id)||id<1) return fail("Invalid promotion ID.",422,"INVALID_AD_ID");
    const result=await env.DB.prepare("INSERT INTO ad_events(ad_id,event_type) SELECT id,? FROM ads WHERE id=? AND status='active'").bind(type,id).run();
    if(!result.meta?.changes) return fail("Promotion not available.",404,"AD_NOT_FOUND");
    const column=type==="click"?"clicks":"impressions";
    await env.DB.prepare("UPDATE ads SET "+column+"="+column+"+1 WHERE id=?").bind(id).run();
    return json({ok:true});
  } catch(err) { return fail(err.message||"Unable to record promotion event.",400,"AD_EVENT_FAILED"); }
}