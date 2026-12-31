import { json, fail, bodyJson, cleanText, assertSameOrigin } from "../../_lib/core.js";
import { ensureCatalog } from "../../_lib/catalog.js";
const BUSINESS_RULES = `You are the UNCLE MJ DIGITAL LAB business assistant. You may ONLY help with UNCLE MJ DIGITAL LAB services, current catalogue prices, booking, order placement, payment stages, service availability, policies, support and related digital business solutions.
Never answer unrelated questions, including general trivia, school homework, politics, jokes, personal advice, gossip or unrelated coding. For unrelated requests reply exactly:
"I'm sorry, I can only assist with UNCLE MJ DIGITAL LAB business inquiries, services, pricing, bookings, and support. If you'd like help choosing a website, app, bot, virtual number, or payment system for your business, I'd be glad to help!"
Never invent a payment confirmation, service availability, delivery promise, discount or price. Use only the live catalogue supplied below. Most project services require 50% upfront and the remaining 50% on final review; MOREAI plans, virtual-number requests, small bots and monthly care are full payment upfront. Explain that the final quote depends on the approved scope. Contact details: lilmjk0fficial@gmail.com, Zimbabwe +263 780 833 935, UK +44 7349 704822, Telegram http://t.me/UNCLEMJbot. Do not ask for card numbers, passwords, API keys or other sensitive credentials.`;
export async function onRequestPost({request,env}) {
  try {
    assertSameOrigin(request);
    if(!env.GEMINI_API_KEY) return fail("The business assistant is not configured yet. Please use the service catalogue or contact our team.",503,"AI_NOT_CONFIGURED");
    const input=await bodyJson(request,12000);
    const message=cleanText(input.message,1200);
    if(message.length<2) return fail("Enter a message to continue.",422,"EMPTY_MESSAGE");
    const ipHash=await (async()=>{const raw=request.headers.get("cf-connecting-ip")||"unknown";const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(raw));return [...new Uint8Array(bytes)].map(v=>v.toString(16).padStart(2,"0")).join("");})();
    await env.DB.prepare("DELETE FROM ai_rate_limits WHERE created_at<datetime('now','-1 day')").run();
    const recentLimit=await env.DB.prepare("SELECT COUNT(*) AS count FROM ai_rate_limits WHERE ip_hash=? AND created_at>=datetime('now','-5 minutes')").bind(ipHash).first();
    if(Number(recentLimit.count)>=12) return fail("Too many assistant messages. Please wait a few minutes or contact support.",429,"AI_RATE_LIMITED");
    await env.DB.prepare("INSERT INTO ai_rate_limits(ip_hash) VALUES(?)").bind(ipHash).run();
    const businessTerms=["service","price","cost","quote","website","web","app","mobile","bot","automation","ai","moreai","virtual","number","whatsapp","telegram","sms","payment","paynow","ecocash","billing","booking","ticket","registration","portal","business","digital","order","project","deposit","balance","invoice","support","contact","refund","delivery","seo","brand","security","maintenance","store","shop","pos","catalog","catalogue","admin","dashboard","account","policy","country","platform","brand kit","package","service desk","hours","turnaround","faq","help me order"];
    const lower=message.toLowerCase();
    if(!businessTerms.some(term=>lower.includes(term))) {
      return json({ok:true,reply:"I'm sorry, I can only assist with UNCLE MJ DIGITAL LAB business inquiries, services, pricing, bookings, and support. If you'd like help choosing a website, app, bot, virtual number, or payment system for your business, I'd be glad to help!"});
    }
    const catalog=await ensureCatalog(env);
    const faq=await env.DB.prepare("SELECT content_key,body FROM site_content WHERE content_key IN ('faq','terms','refund','acceptableUse')").all();
    const liveContext=(catalog.results||[]).map(s=>({
      name:s.name,priceUsd:Number(s.price),category:s.category,turnaround:s.turnaround,
      payment:s.upfront ? "100% upfront" : "50% deposit, 50% on completion",
      available:Number(s.active)===1
    }));
    const recent=Array.isArray(input.history)?input.history.slice(-8).map(m=>({
      role:m.role==="model"?"model":"user",parts:[{text:cleanText(m.text,1200)}]
    })).filter(m=>m.parts[0].text.length>0):[];
    const system=`${BUSINESS_RULES}\n\nLIVE SERVICE CATALOGUE (USD): ${JSON.stringify(liveContext)}\n\nCURRENT BUSINESS POLICIES: ${JSON.stringify((faq.results||[]).map(x=>({key:x.content_key,body:x.body}))) }\n\nThis catalogue and policy data is the authoritative source. Do not rely on memorized prices.`;
    const response=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${env.GEMINI_MODEL||"gemini-3.8-flash"}:generateContent`,{
      method:"POST",headers:{"content-type":"application/json","x-goog-api-key":env.GEMINI_API_KEY},
      body:JSON.stringify({systemInstruction:{parts:[{text:system}]},contents:[...recent,{role:"user",parts:[{text:message}]}],generationConfig:{temperature:0.25,maxOutputTokens:500}})
    });
    const data=await response.json();
    if(!response.ok) return fail("The assistant service is temporarily unavailable. Please contact our team directly.",502,"AI_PROVIDER_ERROR");
    const reply=data.candidates?.[0]?.content?.parts?.map(p=>p.text||"").join("").trim();
    if(!reply) return fail("The assistant returned an empty response. Please try again.",502,"AI_EMPTY_RESPONSE");
    return json({ok:true,reply,model:data.modelVersion||env.GEMINI_MODEL||"gemini-3.8-flash"});
  } catch(err) { return fail(err.message||"Unable to process your message.",400,"AI_CHAT_FAILED"); }
}