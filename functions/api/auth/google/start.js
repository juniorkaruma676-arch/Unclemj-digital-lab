import { randomHex, fail, sessionCookie } from "../../../_lib/core.js";
export async function onRequestGet({ request, env }) {
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) return fail("Google sign-in is not configured yet. Add the Google OAuth credentials in Cloudflare Pages settings.",503,"GOOGLE_OAUTH_NOT_CONFIGURED");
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