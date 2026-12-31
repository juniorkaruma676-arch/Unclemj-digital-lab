import { json, fail, createSession, sessionCookie, randomHex, sha256 } from "../../../_lib/core.js";
function readCookie(request,name) {
  const item=(request.headers.get("cookie")||"").split(";").map(s=>s.trim()).find(s=>s.startsWith(name+"="));
  return item ? decodeURIComponent(item.slice(name.length+1)) : "";
}
export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const expected = readCookie(request,"umj_oauth_state");
  if (!code || !state || !expected || state !== expected) return fail("Google sign-in could not be verified. Please try again.",400,"OAUTH_STATE_INVALID");
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) return fail("Google sign-in is not configured.",503,"GOOGLE_OAUTH_NOT_CONFIGURED");
  const redirectUri = new URL("/api/auth/google/callback",request.url).toString();
  const tokenResponse = await fetch("https://oauth2.googleapis.com/token",{method:"POST",headers:{"content-type":"application/x-www-form-urlencoded"},body:new URLSearchParams({code,client_id:env.GOOGLE_CLIENT_ID,client_secret:env.GOOGLE_CLIENT_SECRET,redirect_uri:redirectUri,grant_type:"authorization_code"})});
  const tokens = await tokenResponse.json();
  if (!tokenResponse.ok || !tokens.access_token) return fail("Google sign-in failed. Please retry.",401,"OAUTH_TOKEN_FAILED");
  const userResponse = await fetch("https://openidconnect.googleapis.com/v1/userinfo",{headers:{Authorization:`Bearer ${tokens.access_token}`}});
  const profile = await userResponse.json();
  if (!userResponse.ok || !profile.email || profile.email_verified !== true || !profile.sub) return fail("Google did not return a verified email address.",401,"OAUTH_PROFILE_FAILED");
  const email = String(profile.email).toLowerCase();
  const role = env.ADMIN_EMAIL && email === env.ADMIN_EMAIL.toLowerCase() ? "admin" : "client";
  await env.DB.prepare("INSERT INTO users(email,google_id,role) VALUES(?,?,?) ON CONFLICT(email) DO UPDATE SET google_id=excluded.google_id,role=CASE WHEN excluded.role='admin' THEN 'admin' ELSE users.role END,updated_at=CURRENT_TIMESTAMP")
    .bind(email,String(profile.sub),role).run();
  const user = await env.DB.prepare("SELECT id,username,role FROM users WHERE email=?").bind(email).first();
  await env.DB.prepare("DELETE FROM sessions WHERE user_id=?").bind(user.id).run();
  const session = await createSession(env,user.id);
  const target = user.username ? (user.role==="admin" ? "/admin.html" : "/") : "/?complete-profile=1";
  const headers=new Headers({Location:new URL(target,request.url).toString(),"Cache-Control":"no-store"});
  headers.append("Set-Cookie",sessionCookie(session));
  headers.append("Set-Cookie","umj_oauth_state=; Path=/api/auth/google; HttpOnly; Secure; SameSite=Lax; Max-Age=0");
  return new Response(null,{status:302,headers});
}