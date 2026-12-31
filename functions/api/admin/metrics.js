import { json, fail, requireAdmin } from "../../_lib/core.js";
export async function onRequestGet({request,env}) {
  const admin=await requireAdmin(request,env);
  if(!admin) return fail("Administrator access is required.",403,"ADMIN_REQUIRED");
  const [revenue,deposits,balance,active,newOrders,clients,inquiries,ads]=await Promise.all([
    env.DB.prepare("SELECT COALESCE(SUM(CASE WHEN payment_status IN ('deposit_paid','paid') THEN (total_amount-balance_due) ELSE 0 END),0) AS amount FROM orders").first(),
    env.DB.prepare("SELECT COALESCE(SUM(due_now),0) AS amount FROM orders WHERE payment_status='unpaid'").first(),
    env.DB.prepare("SELECT COALESCE(SUM(balance_due),0) AS amount FROM orders WHERE payment_status='deposit_paid'").first(),
    env.DB.prepare("SELECT COUNT(*) AS count FROM orders WHERE milestone_status IN ('50% Deposit Paid','In Progress','Ready for Review')").first(),
    env.DB.prepare("SELECT COUNT(*) AS count FROM orders WHERE created_at>=datetime('now','-7 days')").first(),
    env.DB.prepare("SELECT COUNT(*) AS count FROM users").first(),
    env.DB.prepare("SELECT COUNT(*) AS count FROM inquiries").first(),
    env.DB.prepare("SELECT COALESCE(SUM(impressions),0) AS impressions,COALESCE(SUM(clicks),0) AS clicks FROM ads").first()
  ]);
  return json({ok:true,kpis:{revenueCollected:Number(revenue.amount),depositsPending:Number(deposits.amount),finalBalancesPending:Number(balance.amount),activeProjects:Number(active.count),newOrders:Number(newOrders.count),registeredClients:Number(clients.count),inquiries:Number(inquiries.count),adImpressions:Number(ads.impressions),adClicks:Number(ads.clicks)}});
}