import { json, fail, bodyJson, cleanText, assertSameOrigin } from "../_lib/core.js";
export async function onRequestPost({ request, env }) {
  try {
    assertSameOrigin(request);
    const input = await bodyJson(request, 12000);
    const name = cleanText(input.name,100);
    const contact = cleanText(input.contact,120);
    const message = cleanText(input.message,3000);
    if (name.length < 2 || contact.length < 5 || message.length < 4) return fail("Please complete your name, contact details and inquiry.",422,"VALIDATION_ERROR");
    await env.DB.prepare("INSERT INTO inquiries(customer_name,customer_contact,message) VALUES(?,?,?)").bind(name,contact,message).run();
    return json({ok:true,message:"Your inquiry has been received. Our team will contact you."},201);
  } catch (err) {
    return fail(err.message || "Unable to submit your inquiry.",400,"INQUIRY_FAILED");
  }
}