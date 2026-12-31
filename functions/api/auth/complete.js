import { json, fail, bodyJson, cleanText, passwordDigest, currentUser, assertSameOrigin } from "../../_lib/core.js";
export async function onRequestPost({request,env}) {
  try {
    assertSameOrigin(request);
    const user=await currentUser(request,env);
    if(!user) return fail("Sign in with Google before completing your profile.",401,"AUTH_REQUIRED");
    const input=await bodyJson(request,5000);
    const username=cleanText(input.username,32);
    const password=String(input.password||"");
    if(!/^[a-zA-Z0-9_.-]{3,24}$/.test(username)) return fail("Username must be 3–24 characters using letters, numbers, dots, underscores or hyphens.",422,"INVALID_USERNAME");
    if(password.length<10 || password.length>128) return fail("Password must be at least 10 characters.",422,"INVALID_PASSWORD");
    if(user.username) return fail("Your profile is already set up.",409,"PROFILE_ALREADY_COMPLETE");
    const digest=await passwordDigest(password);
    try {
      await env.DB.prepare("UPDATE users SET username=?,password_salt=?,password_hash=?,updated_at=CURRENT_TIMESTAMP WHERE id=?")
        .bind(username,digest.salt,digest.hash,user.id).run();
    } catch { return fail("That username is already taken. Choose another one.",409,"USERNAME_TAKEN"); }
    return json({ok:true,username,role:user.role});
  } catch(err) { return fail(err.message||"Unable to complete your profile.",400,"PROFILE_SETUP_FAILED"); }
}