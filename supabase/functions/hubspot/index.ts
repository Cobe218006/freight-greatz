// Freight Greatz — HubSpot server lane (Supabase Edge Function)
// The HubSpot token lives ONLY on the server, as the HUBSPOT_TOKEN secret.
// The app calls this function; the token never reaches the browser.
//
// Contract with the app (greatz.html hsCall):
//   GET  -> { connected: true|false, message? }
//   POST { action: "send", lead: { name, phone, email, city, state } }
//        -> { sent: true|false, message?, companyId?, contactId? }
// Send = find the company by exact name in HubSpot, update it with any
// provided fields, or create it; if an email is present, find-or-create
// the contact and associate it with the company. Nothing else is written.

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

function json(body, status) {
  return new Response(JSON.stringify(body), {
    status: status || 200,
    headers: { ...cors, "Content-Type": "application/json" },
  });
}

async function hs(path, opts) {
  const token = Deno.env.get("HUBSPOT_TOKEN");
  const init = { ...(opts || {}) };
  init.headers = {
    "Authorization": "Bearer " + token,
    "Content-Type": "application/json",
    ...((opts && opts.headers) || {}),
  };
  const r = await fetch("https://api.hubapi.com" + path, init);
  let j = null;
  try { j = await r.json(); } catch (e) { /* empty body */ }
  return { r, j };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const token = Deno.env.get("HUBSPOT_TOKEN");
  if (!token) {
    return json({
      connected: false,
      sent: false,
      message: "HubSpot token is not set on the server yet (Supabase secret HUBSPOT_TOKEN).",
    });
  }
  try {
    if (req.method === "GET") {
      const { r } = await hs("/crm/v3/objects/companies?limit=1&properties=name");
      if (r.ok) return json({ connected: true });
      return json({
        connected: false,
        message: "HubSpot answered HTTP " + r.status + " — the token on the server was not accepted.",
      });
    }
    const body = await req.json().catch(() => ({}));
    if (body && body.action === "send" && body.lead && body.lead.name) {
      const lead = body.lead;
      const s = await hs("/crm/v3/objects/companies/search", {
        method: "POST",
        body: JSON.stringify({
          filterGroups: [{ filters: [{ propertyName: "name", operator: "EQ", value: lead.name }] }],
          properties: ["name", "phone", "city", "state"],
          limit: 1,
        }),
      });
      let companyId = s.j && s.j.results && s.j.results[0] ? s.j.results[0].id : null;
      const props = { name: lead.name };
      if (lead.phone) props.phone = lead.phone;
      if (lead.city) props.city = lead.city;
      if (lead.state) props.state = lead.state;
      if (companyId) {
        const p = await hs("/crm/v3/objects/companies/" + companyId, {
          method: "PATCH",
          body: JSON.stringify({ properties: props }),
        });
        if (!p.r.ok) return json({ sent: false, message: "HubSpot update answered HTTP " + p.r.status + "." });
      } else {
        const c = await hs("/crm/v3/objects/companies", {
          method: "POST",
          body: JSON.stringify({ properties: props }),
        });
        if (!c.r.ok || !c.j) return json({ sent: false, message: "HubSpot create answered HTTP " + c.r.status + "." });
        companyId = c.j.id;
      }
      let contactId = null;
      if (lead.email) {
        const cs = await hs("/crm/v3/objects/contacts/search", {
          method: "POST",
          body: JSON.stringify({
            filterGroups: [{ filters: [{ propertyName: "email", operator: "EQ", value: lead.email }] }],
            limit: 1,
          }),
        });
        contactId = cs.j && cs.j.results && cs.j.results[0] ? cs.j.results[0].id : null;
        if (!contactId) {
          const cc = await hs("/crm/v3/objects/contacts", {
            method: "POST",
            body: JSON.stringify({ properties: { email: lead.email } }),
          });
          if (cc.r.ok && cc.j) contactId = cc.j.id;
        }
        if (contactId && companyId) {
          await hs("/crm/v4/objects/companies/" + companyId + "/associations/default/contacts/" + contactId, { method: "PUT" });
        }
      }
      return json({ sent: true, companyId: companyId, contactId: contactId });
    }
    return json({ connected: false, sent: false, message: "Unknown action." });
  } catch (e) {
    return json({
      connected: false,
      sent: false,
      message: "HubSpot lane error: " + (e && e.message ? e.message : "unknown"),
    });
  }
});
