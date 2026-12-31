import { json, fail, bodyJson, cleanText, passwordDigest, createSession, sessionCookie, assertSameOrigin, constantTimeEqual } from "../../_lib/core.js";
export async function onRequestPost({request,env}) {
  try {
    assertSameOrigin(request);
    const input=await bodyJson(request,5000);
    const username=cleanText(input.username,32);
    const password=String(input.password||"");
    if(!username || !password || password.length>128) return fail("Enter your username and password.",422,"VALIDATION_ERROR");
    const user=await env.DB.prepare("SELECT id,email,username,password_salt,password_hash,role FROM users WHERE username=? COLLATE NOCASE").bind(username).first();
    if(!user || !user.password_salt || !user.password_hash) return fail("The username or password is incorrect.",401,"LOGIN_FAILED");
    const digest=await passwordDigest(password,user.password_salt);
    if(!constantTimeEqual(digest.hash,user.password_hash)) return fail("The username or password is incorrect.",401,"LOGIN_FAILED");
    const token=await createSession(env,user.id);
    return json({ok:true,user:{username:user.username,email:user.email,role:user.role}},200,{"Set-Cookie":sessionCookie(token)});
  } catch(err) { return fail(err.message||"Unable to sign in.",400,"LOGIN_FAILED"); }
}