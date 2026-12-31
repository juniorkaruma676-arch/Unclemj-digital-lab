import { json, deleteSession, clearSessionCookie, assertSameOrigin } from "../../_lib/core.js";
export async function onRequestPost({request,env}) {
  assertSameOrigin(request);
  await deleteSession(request,env);
  return json({ok:true},200,{"Set-Cookie":clearSessionCookie()});
}