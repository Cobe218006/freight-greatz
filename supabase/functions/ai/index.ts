// Freight Greatz — AI server lane (Supabase Edge Function)
// The durable fix for the public app's brain: provider keys live ONLY on
// the server, as function secrets (GEMINI_API_KEY, GROQ_API_KEY,
// OPENROUTER_API_KEY — any one of them lights the lane). The app calls
// this function; the keys never reach the browser, and the public site
// stops depending on per-device browser keys and browser CORS.
//
// Contract with the app (greatz.html aiCall):
//   GET  -> { connected: true|false, message? }
//   POST { system?, temperature?, messages: [{role, content}] }
//        -> { connected: true, provider, model, text }   on first success
//        -> HTTP 429 { connected: true, limited: true, message } when
//           every configured lane is rate-limited
//        -> HTTP 502 { connected: true, message } when lanes errored
//        -> { connected: false, message } when no secret is set at all
//
// Lane order server-side (2027-01-01 lane consult): Gemini strongest free
// full model first (gemini-2.5-pro, falling to gemini-2.5-flash inside
// the lane), then Groq (openai/gpt-oss-120b, then qwen/qwen3.8-27b),
// then OpenRouter's strongest confirmed free models. A 429 moves to the
// next model/lane — never a retry loop. Nothing here invents a reply:
// if no lane answers, the app falls back to its device-key lanes and
// says so.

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

function configured() {
  return {
    gemini: !!Deno.env.get("GEMINI_API_KEY"),
    groq: !!Deno.env.get("GROQ_API_KEY"),
    openrouter: !!Deno.env.get("OPENROUTER_API_KEY"),
  };
}

async function tryGemini(body, key) {
  const contents = (body.messages || []).map((m) => {
    const parts = [];
    if (typeof m.content === "string") parts.push({ text: m.content });
    else if (Array.isArray(m.content)) {
      for (const c of m.content) {
        if (c.type === "text") parts.push({ text: c.text });
        else if (c.image_url && typeof c.image_url.url === "string") {
          const mm = /^data:(.+?);base64,(.*)$/.exec(c.image_url.url);
          if (mm) parts.push({ inlineData: { mimeType: mm[1], data: mm[2] } });
        }
      }
    }
    return { role: m.role === "assistant" ? "model" : "user", parts };
  });
  const models = ["gemini-2.5-pro", "gemini-2.5-flash"];
  let last = "";
  let limited = false;
  for (const model of models) {
    const r = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent",
      {
        method: "POST",
        headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: body.system ? { parts: [{ text: body.system }] } : undefined,
          contents,
          generationConfig: { temperature: body.temperature ?? 0.4 },
        }),
      },
    );
    const j = await r.json().catch(() => null);
    if (!r.ok) {
      if (r.status === 429) limited = true;
      last = "Gemini (" + model + "): " + ((j && j.error && j.error.message) || ("HTTP " + r.status));
      continue;
    }
    const t = (((j && j.candidates || [])[0] || {}).content || {}).parts;
    const text = (t || []).map((x) => x.text || "").join("");
    if (text) return { provider: "gemini", model, text };
    last = "Gemini (" + model + ") returned no text.";
  }
  return { error: last, limited };
}

async function tryOpenAIStyle(name, base, key, models, body) {
  const messages = [];
  if (body.system) messages.push({ role: "system", content: body.system });
  for (const m of body.messages || []) messages.push({ role: m.role, content: m.content });
  let last = "";
  let limited = false;
  for (const model of models) {
    const r = await fetch(base + "/chat/completions", {
      method: "POST",
      headers: { "Authorization": "Bearer " + key, "Content-Type": "application/json" },
      body: JSON.stringify({ model, messages, temperature: body.temperature ?? 0.4 }),
    });
    const j = await r.json().catch(() => null);
    if (!r.ok) {
      if (r.status === 429) limited = true;
      last = name + " (" + model + "): " + ((j && j.error && j.error.message) || ("HTTP " + r.status));
      continue;
    }
    const text = j && j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content;
    if (text) return { provider: name === "Groq" ? "groq" : "openrouter", model, text };
    last = name + " (" + model + ") returned no text.";
  }
  return { error: last, limited };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const cfg = configured();
  if (!cfg.gemini && !cfg.groq && !cfg.openrouter) {
    return json({
      connected: false,
      message: "No AI provider key is set on the server yet (Supabase secrets GEMINI_API_KEY / GROQ_API_KEY / OPENROUTER_API_KEY).",
    });
  }
  try {
    if (req.method === "GET") {
      // Honest probe: ask the first configured provider for its model
      // list. Connected only when it actually answers.
      if (cfg.gemini) {
        const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=1", {
          headers: { "x-goog-api-key": Deno.env.get("GEMINI_API_KEY") },
        });
        if (r.ok) return json({ connected: true });
        return json({ connected: false, message: "Gemini answered HTTP " + r.status + " — the server key was not accepted." });
      }
      const base = cfg.groq ? "https://api.groq.com/openai/v1" : "https://openrouter.ai/api/v1";
      const key = cfg.groq ? Deno.env.get("GROQ_API_KEY") : Deno.env.get("OPENROUTER_API_KEY");
      const r = await fetch(base + "/models", { headers: { "Authorization": "Bearer " + key } });
      if (r.ok) return json({ connected: true });
      return json({ connected: false, message: "The AI provider answered HTTP " + r.status + " — the server key was not accepted." });
    }
    const body = await req.json().catch(() => ({}));
    if (!body || !Array.isArray(body.messages) || !body.messages.length) {
      return json({ connected: true, message: "No messages in the request." }, 400);
    }
    const tried = [];
    let anyLimited = false;
    if (cfg.gemini) {
      const out = await tryGemini(body, Deno.env.get("GEMINI_API_KEY"));
      if (out.text) return json({ connected: true, provider: out.provider, model: out.model, text: out.text });
      tried.push(out.error); if (out.limited) anyLimited = true;
    }
    if (cfg.groq) {
      const out = await tryOpenAIStyle("Groq", "https://api.groq.com/openai/v1", Deno.env.get("GROQ_API_KEY"),
        ["openai/gpt-oss-120b", "qwen/qwen3.8-27b"], body);
      if (out.text) return json({ connected: true, provider: out.provider, model: out.model, text: out.text });
      tried.push(out.error); if (out.limited) anyLimited = true;
    }
    if (cfg.openrouter) {
      const out = await tryOpenAIStyle("OpenRouter", "https://openrouter.ai/api/v1", Deno.env.get("OPENROUTER_API_KEY"),
        ["google/gemini-2.5-flash:free", "nvidia/nemotron-3-ultra-550b-a55b:free", "z-ai/glm-5.3:free"], body);
      if (out.text) return json({ connected: true, provider: out.provider, model: out.model, text: out.text });
      tried.push(out.error); if (out.limited) anyLimited = true;
    }
    if (anyLimited) return json({ connected: true, limited: true, message: "Every configured AI lane is rate-limited right now. " + tried.join(" · ") }, 429);
    return json({ connected: true, message: "No AI lane answered. " + tried.join(" · ") }, 502);
  } catch (e) {
    return json({ connected: true, message: "AI lane error: " + (e && e.message || e) }, 502);
  }
});
