import { json, fail, bodyJson, cleanText, requireAdmin, assertSameOrigin } from "../../_lib/core.js";
const placements=["top-ticker","hero-spotlight","in-feed","services-sidebar","floating-promo","ads-hub"];
const types=["video","app-launch","discount","platform-update","business-tip"];
export async function onRequestGet({request,env}) {
  const admin=await requireAdmin(request,env);
  if(!admin) return fail("Administrator access is required.",403,"ADMIN_REQUIRED");
  const result=await env.DB.prepare("SELECT * FROM ads ORDER BY pinned DESC,created_at DESC LIMIT 200").all();
  return json({ok:true,ads:result.results||[]});
}
export async function onRequestPost({request,env}) {
  try {
    assertSameOrigin(request);
    const admin=await requireAdmin(request,env);
    if(!admin) return fail("Administrator access is required.",403,"ADMIN_REQUIRED");
    const input=await bodyJson(request,12000);
    const title=cleanText(input.title,120);
    const type=cleanText(input.type,30);
    const placement=cleanText(input.placement,40);
    const content=cleanText(input.content,4000);
    if(title.length<3||!types.includes(type)||!placements.includes(placement)) return fail("Provide a title, valid update type and placement.",422,"VALIDATION_ERROR");
    const result=await env.DB.prepare("INSERT INTO ads(title,type,content,placement,starts_at,ends_at,status,pinned) VALUES(?,?,?,?,?,?,?,?)")
      .bind(title,type,content,placement,cleanText(input.startsAt,40)||null,cleanText(input.endsAt,40)||null,input.status==="active"?"active":"paused",input.pinned?1:0).run();
    return json({ok:true,id:result.meta?.last_row_id||null},201);
  } catch(err) { return fail(err.message||"Unable to create promotion.",400,"AD_CREATE_FAILED"); }
}
export async function onRequestPatch({request,env}) {
  try {
    assertSameOrigin(request);
    const admin=await requireAdmin(request,env);
    if(!admin) return fail("Administrator access is required.",403,"ADMIN_REQUIRED");
    const input=await bodyJson(request,6000);
    const id=Number(input.id);
    if(!Number.isInteger(id)||id<1) return fail("Invalid promotion ID.",422,"VALIDATION_ERROR");
    if(input.action==="delete") await env.DB.prepare("DELETE FROM ads WHERE id=?").bind(id).run();
    else await env.DB.prepare("UPDATE ads SET title=COALESCE(?,title),content=COALESCE(?,content),placement=COALESCE(?,placement),status=COALESCE(?,status),pinned=COALESCE(?,pinned),starts_at=COALESCE(?,starts_at),ends_at=COALESCE(?,ends_at),updated_at=CURRENT_TIMESTAMP WHERE id=?")
      .bind(input.title?cleanText(input.title,120):null,input.content?cleanText(input.content,4000):null,placements.includes(input.placement)?input.placement:null,["active","paused"].includes(input.status)?input.status:null,input.pinned===undefined?null:(input.pinned?1:0),input.startsAt?cleanText(input.startsAt,40):null,input.endsAt?cleanText(input.endsAt,40):null,id).run();
    return json({ok:true});
  } catch(err) { return fail(err.message||"Unable to update promotion.",400,"AD_UPDATE_FAILED"); }
}