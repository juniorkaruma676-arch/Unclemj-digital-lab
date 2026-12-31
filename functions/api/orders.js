import { json, fail, bodyJson, cleanText, money, currentUser, requireUser, assertSameOrigin } from "../_lib/core.js";
import { ensureCatalog } from "../_lib/catalog.js";

export async function onRequestGet({ request, env }) {
  const user = await requireUser(request, env);
  if (!user) return fail("Sign in to view your orders.", 401, "AUTH_REQUIRED");
  const rows = await env.DB.prepare(
    "SELECT order_code,items_json,currency,total_amount,due_now,balance_due,milestone_status,payment_status,created_at,updated_at FROM orders WHERE user_id=? OR customer_email=? ORDER BY created_at DESC LIMIT 100"
  ).bind(user.id, user.email).all();
  return json({ ok: true, orders: (rows.results || []).map(o => ({...o, items: JSON.parse(o.items_json)})) });
}

export async function onRequestPost({ request, env }) {
  try {
    assertSameOrigin(request);
    const input = await bodyJson(request, 24000);
    const name = cleanText(input.customerName, 100);
    const contact = cleanText(input.customerContact, 120);
    const email = cleanText(input.customerEmail, 180).toLowerCase();
    const notes = cleanText(input.notes, 3000);
    if (name.length < 2 || contact.length < 5) return fail("Enter your name and a valid contact number or email.", 422, "VALIDATION_ERROR");
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail("Enter a valid email address.", 422, "VALIDATION_ERROR");
    if (!Array.isArray(input.items) || input.items.length < 1 || input.items.length > 20) return fail("Your order must contain between 1 and 20 service items.", 422, "VALIDATION_ERROR");

    const data = await ensureCatalog(env);
    const catalog = new Map((data.results || []).map(s => [s.id, s]));
    const selected = [];
    for (const item of input.items) {
      const id = cleanText(item.id, 80);
      const qty = Math.max(1, Math.min(5, Math.floor(Number(item.quantity) || 1)));
      const service = catalog.get(id);
      if (!service || !service.active) return fail("One of the selected services is no longer available. Refresh the catalogue and try again.", 409, "CATALOG_CHANGED");
      selected.push({ id: service.id, name: service.name, category: service.category, unitPrice: Number(service.price), quantity: qty, upfront: Number(service.upfront) === 1, turnaround: service.turnaround });
    }

    const subtotal = money(selected.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0));
    const count = selected.reduce((sum, item) => sum + item.quantity, 0);
    const bundleRate = count >= 3 ? 0.15 : count === 2 ? 0.10 : 0;
    const promoRate = cleanText(input.promoCode, 20).toUpperCase() === "UMJ10" ? 0.10 : 0;
    const afterBundle = money(subtotal * (1 - bundleRate));
    const total = money(afterBundle * (1 - promoRate));
    const rawDue = selected.reduce((sum, item) => sum + item.unitPrice * item.quantity * (item.upfront ? 1 : 0.5), 0);
    const dueNow = subtotal ? money(rawDue * (total / subtotal)) : 0;
    const balance = money(total - dueNow);
    const paymentMode = balance > 0 ? "50% deposit + 50% on delivery" : "100% upfront";
    const user = await currentUser(request, env);
    let orderCode = "";
    for (let i = 0; i < 5; i++) {
      orderCode = "UMJ-2026-" + String(1000 + Math.floor(Math.random() * 9000));
      try {
        await env.DB.prepare(
          "INSERT INTO orders(order_code,user_id,customer_name,customer_contact,customer_email,notes,items_json,currency,total_amount,due_now,balance_due,payment_mode,milestone_status,payment_status) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)"
        ).bind(orderCode, user?.id || null, name, contact, email || null, notes, JSON.stringify(selected), "USD", total, dueNow, balance, paymentMode, balance > 0 ? "Pending Deposit" : "Awaiting Full Payment", "unpaid").run();
        break;
      } catch (err) {
        if (i === 4) throw err;
      }
    }
    await env.DB.prepare("INSERT INTO audit_log(actor,action,entity_type,entity_id,details_json) VALUES(?,?,?,?,?)")
      .bind(user?.email || contact, "order_created", "order", orderCode, JSON.stringify({total,dueNow,balance,items:selected.length})).run();
    return json({ ok: true, order: { orderCode, currency:"USD", items:selected, subtotal, bundleDiscount:money(subtotal-afterBundle), promoDiscount:money(afterBundle-total), total, dueNow, balance, paymentMode, milestoneStatus: balance > 0 ? "Pending Deposit" : "Awaiting Full Payment", paymentStatus:"unpaid", createdAt:new Date().toISOString() } }, 201);
  } catch (err) {
    return fail(err.message || "Unable to create the order. Please try again.", 400, "ORDER_CREATE_FAILED");
  }
}