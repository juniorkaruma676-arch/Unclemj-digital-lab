import { json, fail } from "../_lib/core.js";
import { ensureCatalog } from "../_lib/catalog.js";
export async function onRequestGet({ env }) {
  try {
    const result = await ensureCatalog(env);
    return json({ ok: true, services: result.results || [] });
  } catch {
    return fail("The service catalogue is temporarily unavailable.", 503, "CATALOG_UNAVAILABLE");
  }
}