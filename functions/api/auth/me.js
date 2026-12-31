import { json, fail, currentUser } from "../../_lib/core.js";
export async function onRequestGet({request,env}) {
  const user=await currentUser(request,env);
  if(!user) return fail("You are not signed in.",401,"AUTH_REQUIRED");
  return json({ok:true,user:{id:user.id,email:user.email,username:user.username,role:user.role,profileComplete:!!user.username}});
}