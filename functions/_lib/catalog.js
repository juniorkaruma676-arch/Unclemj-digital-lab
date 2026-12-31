export const DEFAULT_CATALOG = [
  ["moreai-basic","MOREAI Basic","AI & Bots",15,"24 Hours",1],
  ["moreai-custom","MOREAI Custom Brain","AI & Bots",30,"24-48 Hours",1],
  ["virtual-numbers","Virtual Numbers","Virtual Numbers",4.99,"5-30 Mins",1],
  ["whatsapp-bots","WhatsApp Bots & Automation","AI & Bots",20,"1-2 Days",1],
  ["telegram-bots","Telegram Bots & Mini-Apps","AI & Bots",35,"2-3 Days",1],
  ["landing-website","Simple Landing Website","Web & Apps",79,"1-2 Days",0],
  ["website-development","Website Development","Web & Apps",149,"2-4 Days",0],
  ["ecommerce-store","E-Commerce Online Store","Web & Apps",250,"3-5 Days",0],
  ["corporate-website","Corporate Multi-Page Website","Web & Apps",299,"4-6 Days",0],
  ["mobile-app","Mobile App (Android & iOS)","Web & Apps",499,"7-14 Days",0],
  ["saas-dashboard","SaaS Dashboard & Admin Portal","Web & Apps",399,"6-10 Days",0],
  ["billing-systems","Online Billing Systems","Payments",100,"2-3 Days",0],
  ["payment-systems","Online Payment Systems","Payments",150,"3-4 Days",0],
  ["paynow-integration","Paynow & Multi-Gateway Integration","Payments",120,"1-3 Days",0],
  ["registration-portals","Registration Portals","Web & Apps",100,"2-3 Days",0],
  ["booking-systems","Booking Systems","Web & Apps",100,"2-4 Days",0],
  ["ticketing-systems","Ticketing Systems (QR Codes)","Web & Apps",120,"2-3 Days",0],
  ["ai-integrations","AI Integrations & Custom Solutions","AI & Bots",200,"3-5 Days",0],
  ["pos-inventory","POS & Inventory System","Payments",220,"3-5 Days",0],
  ["brand-uiux","Brand Identity & UI/UX Kit","Growth & Security",90,"1-3 Days",0],
  ["seo-speed","SEO & Speed Optimization","Growth & Security",85,"1-2 Days",0],
  ["domain-email-ssl","Domain, Business Email & SSL","Growth & Security",60,"Same Day",0],
  ["cybersecurity","Cybersecurity Audit & Hardening","Growth & Security",180,"2-4 Days",0],
  ["maintenance","Maintenance & Support","Growth & Security",45,"Monthly",1]
].map(([id,name,category,price,turnaround,upfront]) => ({id,name,category,price,turnaround,upfront,active:1}));

export async function ensureCatalog(env) {
  if (!env.DB) throw new Error("Database binding DB is not configured.");
  await env.DB.batch(DEFAULT_CATALOG.map(s => env.DB.prepare(
    "INSERT OR IGNORE INTO services(id,name,category,price,turnaround,upfront,active,payload_json) VALUES(?,?,?,?,?,?,1,?)"
  ).bind(s.id,s.name,s.category,s.price,s.turnaround,s.upfront,JSON.stringify(s))));
  return env.DB.prepare("SELECT id,name,category,price,turnaround,upfront,active FROM services WHERE active=1 ORDER BY name").all();
}
