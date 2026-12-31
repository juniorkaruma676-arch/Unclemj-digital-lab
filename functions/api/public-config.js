import { json } from "../_lib/core.js";
export async function onRequestGet({request,env}) {
  const origin=new URL(request.url).origin;
  let heroVideoUrl="";
  try {
    const candidate=new URL(env.HERO_VIDEO_URL||"");
    if(candidate.protocol==="https:" && candidate.origin!==origin) heroVideoUrl=candidate.toString();
    else if(candidate.origin===origin) heroVideoUrl=candidate.toString();
  } catch {}
  return json({ok:true,siteUrl:env.SITE_URL||origin,heroVideoUrl,googleOAuthConfigured:!!(env.GOOGLE_CLIENT_ID&&env.GOOGLE_CLIENT_SECRET),paynowConfigured:!!(env.PAYNOW_INTEGRATION_ID&&env.PAYNOW_INTEGRATION_KEY),assistantConfigured:!!env.GEMINI_API_KEY});
}