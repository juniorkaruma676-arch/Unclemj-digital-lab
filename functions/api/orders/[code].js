import { json, fail } from "../../_lib/core.js";
export async function onRequestGet({ params, env }) {
  const code = String(params.code || "").toUpperCase();
  if (!/^UMJ-20\d{2}-\d{4}$/.test(code)) return fail("Enter a valid order reference.", 422, "INVALID_ORDER_CODE");
  const order = await env.DB.prepare(
    "SELECT order_code,items_json,currency,total_amount,due_now,balance_due,milestone_status,payment_status,created_at,updated_at FROM orders WHERE order_code=?"
  ).bind(code).first();
  if (!order) return fail("No order was found with that reference.", 404, "ORDER_NOT_FOUND");
  return json({ ok:true, order:{...order,items:JSON.parse(order.items_json)} });
}