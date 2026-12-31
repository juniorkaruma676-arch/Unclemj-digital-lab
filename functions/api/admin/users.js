import { json, fail, requireAdmin } from "../../_lib/core.js";
export async function onRequestGet({request,env}) {
  const admin=await requireAdmin(request,env);
  if(!admin) return fail("Administrator access is required.",403,"ADMIN_REQUIRED");
  const result=await env.DB.prepare("SELECT u.id,u.email,u.username,u.role,u.created_at,COUNT(o.id) AS orders_count,COALESCE(SUM(o.balance_due),0) AS balance_due FROM users u LEFT JOIN orders o ON o.user_id=u.id GROUP BY u.id ORDER BY u.created_at DESC LIMIT 300").all();
  return json({ok:true,users:result.results||[]});
}