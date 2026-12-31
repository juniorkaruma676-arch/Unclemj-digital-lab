import { json, fail, requireAdmin } from "../../_lib/core.js";
export async function onRequestGet({request,env}) {
  const admin=await requireAdmin(request,env);
  if(!admin) return fail("Administrator access is required.",403,"ADMIN_REQUIRED");
  const result=await env.DB.prepare("SELECT * FROM inquiries ORDER BY created_at DESC LIMIT 200").all();
  return json({ok:true,inquiries:result.results||[]});
}