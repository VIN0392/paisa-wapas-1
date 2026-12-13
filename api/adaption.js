// Server-side bridge to Adaption's hosted models. The API key never reaches the browser.
const BASE = "https://api.prod.adaptionlabs.ai/api/v1";
const WANTED = process.env.ADAPTION_MODEL || "qwen3.8-27b";
let modelId = null;

function send(res, status, data) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify(data));
}

async function readBody(req) {
  if (req.body !== undefined) return typeof req.body === "string" ? JSON.parse(req.body) : req.body;
  let raw = "";
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 20000) throw new Error("Request too large");
  }
  return JSON.parse(raw || "{}");
}

// Use the exact ID that Adaption lists, with or without an "adaption/" prefix
async function resolveModel(headers) {
  if (modelId) return modelId;
  const r = await fetch(`${BASE}/models`, { headers });
  const text = await r.text();
  if (!r.ok) {
    console.error("Adaption /models failed", r.status, text);
    return WANTED;
  }
  const json = JSON.parse(text);
  const list = Array.isArray(json) ? json : json.data || json.models || [];
  const ids = list.map((m) => m.id || m.name || m);
  console.log("Models this key can use:", ids.join(", "));
  modelId = ids.find((id) => id === WANTED) || ids.find((id) => String(id).endsWith(WANTED)) || WANTED;
  return modelId;
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") return send(res, 405, { error: "Use POST" });
  const key = process.env.ADAPTION_API_KEY;
  if (!key || key.startsWith("paste-")) return send(res, 500, { error: "ADAPTION_API_KEY is not set on the server" });
  try {
    const { messages } = await readBody(req);
    if (!Array.isArray(messages) || messages.length > 4 || JSON.stringify(messages).length > 8000) {
      return send(res, 400, { error: "Invalid messages" });
    }
    const headers = { Authorization: `Bearer ${key}`, "Content-Type": "application/json" };
    const model = await resolveModel(headers);
    const r = await fetch(`${BASE}/chat/completions`, {
      method: "POST",
      headers,
      body: JSON.stringify({ model, messages, temperature: 0.1, max_tokens: 4000 }),
    });
    const text = await r.text();
    if (!r.ok) {
      console.error("Adaption error", r.status, model, text);
      return send(res, r.status, { error: text, model });
    }
    const data = JSON.parse(text);
    const msg = data.choices?.[0]?.message;
    if (msg?.content) msg.content = msg.content.replace(/<think>[\s\S]*?<\/think>/g, "").trim();
    return send(res, 200, { ...data, model });
  } catch (err) {
    console.error(err);
    return send(res, 502, { error: err.message });
  }
};
