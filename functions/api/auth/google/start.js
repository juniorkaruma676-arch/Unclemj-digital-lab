import { randomHex, fail, sessionCookie } from "../../../_lib/core.js";
export async function onRequestGet({ request, env }) {
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
    const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#040b1a"><title>Sign-in setup required — UNCLE MJ DIGITAL LAB</title><style>body{margin:0;background:#f0f6ff;color:#10203c;font:16px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}.wrap{max-width:620px;margin:10vh auto;padding:24px}.panel{background:white;border:1px solid #dbeafe;border-radius:20px;padding:28px;box-shadow:0 16px 48px #0b3b7d12}h1{letter-spacing:-.03em}a{display:inline-block;background:#0066ff;color:white;text-decoration:none;padding:12px 18px;border-radius:10px;font-weight:800}.muted{color:#64748b;line-height:1.6}</style><main class="wrap"><section class="panel"><p style="color:#0052cc;font-weight:900;letter-spacing:.1em">UNCLE MJ DIGITAL LAB</p><h1>Administrator sign-in is not configured yet.</h1><p class="muted">The Admin Command Center is online, but Google OAuth credentials have not been added to the production environment. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in Cloudflare Pages → Settings → Variables and Secrets, then retry sign-in.</p><p class="muted">Use this authorised callback URL in Google Cloud Console:</p><p><code>${new URL("/api/auth/google/callback",request.url).toString()}</code></p><a href="/admin">Return to Admin Command Center</a></section></main></html>`;
    return new Response(html,{status:503,headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
  }
  const state = await randomHex(24);
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    redirect_uri: new URL("/api/auth/google/callback", request.url).toString(),
    response_type: "code",
    scope: "openid email profile",
    state,
    prompt: "select_account"
  }).toString();
  return new Response(null,{status:302,headers:{Location:url.toString(),"Set-Cookie":`umj_oauth_state=${state}; Path=/api/auth/google; HttpOnly; Secure; SameSite=Lax; Max-Age=600`,"Cache-Control":"no-store"}});
}