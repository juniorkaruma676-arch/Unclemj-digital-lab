import { json } from "../_lib/core.js";
export async function onRequestGet({ env }) {
  const dbReady = !!env.DB;
  let dbOk = false;
  if (dbReady) {
    try { await env.DB.prepare("SELECT 1 AS ok").first(); dbOk = true; } catch {}
  }
  return json({
    ok: dbOk,
    service: "UNCLE MJ DIGITAL LAB",
    checks: {
      database: dbOk ? "operational" : "not_configured",
      googleOAuth: env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET ? "configured" : "awaiting_credentials",
      paynow: env.PAYNOW_INTEGRATION_ID && env.PAYNOW_INTEGRATION_KEY ? "configured" : "awaiting_credentials",
      businessAssistant: env.GEMINI_API_KEY ? "configured" : "awaiting_credentials"
    }
  }, dbOk ? 200 : 503);
}