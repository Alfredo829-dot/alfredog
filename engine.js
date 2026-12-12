/* AlfredoG · motor: almacenamiento, proveedores gratis con llaves rotando, búsqueda, voz, fotos. */
"use strict";
(function(){
const AG = window.AG = window.AG || {};

/* ---------- almacenamiento (todo en el navegador de ella) ---------- */
const LS = { get(k, d) { try { const v = localStorage.getItem("ag_" + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem("ag_" + k, JSON.stringify(v)); return true; } catch (e) { return false; } }, del(k) { localStorage.removeItem("ag_" + k); } };
AG.LS = LS;
AG.DEF_CFG = { nombre: "Cielo", adult: false, intense: false, intensity: 6, mood: "auto", autoMood: "travieso", persona_extra: "", first: true, voz_auto: false, voz_browser: true, voz_key: "",
  photo_engine: "auto", img_url: "", img_token: "", theme: "ambar", polli_text: false, mic_send: false };
AG.cfg = () => Object.assign({}, AG.DEF_CFG, LS.get("cfg", {}));
AG.saveCfg = (c) => LS.set("cfg", c);
AG.PROVS = [ /* id, nombre, base, máx. llaves, link, ejemplo */
  ["groq", "Groq", "https://api.groq.com/openai/v1", 3, "https://console.groq.com/keys", "gsk_…"],
  ["gemini", "Gemini", "https://generativelanguage.googleapis.com/v1beta", 3, "https://aistudio.google.com/app/apikey", "AIza…"],
  ["openrouter", "OpenRouter", "https://openrouter.ai/api/v1", 2, "https://openrouter.ai/settings/keys", "sk-or-…"],
  ["cohere", "Cohere", "https://api.cohere.com/compatibility/v1", 1, "https://dashboard.cohere.com/api-keys", ""],
  ["aihubmix", "AIHubMix", "https://aihubmix.com/v1", 1, "https://console.aihubmix.com/workspaces/default/keys", "sk-…"]
];
AG.keys = () => { const k = LS.get("keys", {}); for (const p of AG.PROVS) if (!Array.isArray(k[p[0]])) k[p[0]] = []; return k; };
AG.saveKeys = (k) => LS.set("keys", k);
const keyList = (prov) => (AG.keys()[prov] || []).map((s) => (s || "").trim()).filter(Boolean);
AG.hasAnyKey = () => AG.PROVS.some((p) => keyList(p[0]).length);

/* IndexedDB: fotos y audios (pesan más que lo que cabe en localStorage) */
const IDB = (() => {
  let dbp = null;
  const open = () => dbp || (dbp = new Promise((res, rej) => { const r = indexedDB.open("alfredog", 1); r.onupgradeneeded = () => { r.result.createObjectStore("img"); r.result.createObjectStore("audio"); }; r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }));
  const tx = async (store, mode, fn) => { const db = await open(); return new Promise((res, rej) => { const t = db.transaction(store, mode); const rq = fn(t.objectStore(store)); t.oncomplete = () => res(rq && rq.result); t.onerror = () => rej(t.error); }); };
  return { get: (s, k) => tx(s, "readonly", (o) => o.get(k)), put: (s, k, v) => tx(s, "readwrite", (o) => o.put(v, k)), del: (s, k) => tx(s, "readwrite", (o) => o.delete(k)), clear: (s) => tx(s, "readwrite", (o) => o.clear()), keys: (s) => tx(s, "readonly", (o) => o.getAllKeys()) };
})();
AG.IDB = IDB;

/* ---------- proveedores ---------- */
const GROQ_PREF = ["qwen/qwen3.8-27b", "moonshotai/kimi-k2-instruct-0905", "qwen/qwen3-32b", "moonshotai/kimi-k2-instruct", "openai/gpt-oss-120b", "llama-3.3-70b-versatile", "openai/gpt-oss-20b", "llama-3.1-8b-instant"];   /* en pruebas, qwen/kimi suenan más a persona que gpt-oss */
const GROQ_ADULT = ["qwen/qwen3.8-27b", "qwen/qwen3-32b", "moonshotai/kimi-k2-instruct-0905", "moonshotai/kimi-k2-instruct", "openai/gpt-oss-120b", "llama-3.3-70b-versatile"];
const GEM_PREF = ["gemini-3.6-flash", "gemini-3.5-flash-lite", "gemini-3.8-flash", "gemini-2.5-flash", "gemini-2.0-flash"];
const OTHER_MODELS = { openrouter: ["openrouter/free", "google/gemma-4-31b-it:free", "nvidia/nemotron-3-ultra-550b-a55b:free"], cohere: ["command-a-03-2025", "command-r-plus-08-2024", "command-r-08-2024"], aihubmix: ["gemma-4-31b-it-free", "glm-4.7-flash-free", "mimo-v2-flash-free"] };
const POLLI = "https://text.pollinations.ai/openai";
const thinky = (m) => /qwen|gpt-oss/.test(m);
const provBase = (id) => (AG.PROVS.find((p) => p[0] === id) || [])[2];
AG.provName = (id) => id === "polli" ? "Pollinations" : (AG.PROVS.find((p) => p[0] === id) || [id, id])[1];

const cool = {}; const rr = {}; const modelCache = {};
const keyId = (k) => k.slice(0, 4) + "…" + k.slice(-3);   // solo para mostrar qué llave falló, nunca la llave completa
function nextKey(prov, keys) {
  const now = Date.now(); let idx = rr[prov] || 0;
  for (let i = 0; i < keys.length; i++) { const k = keys[(idx + i) % keys.length]; if (!cool[k] || cool[k] < now) { rr[prov] = (idx + i + 1) % keys.length; return k; } }
  return null;
}
AG.coolingCount = () => { const now = Date.now(); let n = 0; for (const k in cool) if (cool[k] > now) n++; return n; };

async function http(url, opts, ms) {
  const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), ms || 30000);
  try { const r = await fetch(url, Object.assign({ signal: ctl.signal }, opts)); const body = await r.text(); return { status: r.status, body }; }
  catch (e) { return { status: 0, body: "", err: e.name === "AbortError" ? "tardó demasiado" : "sin conexión o bloqueado (CORS)" }; }
  finally { clearTimeout(to); }
}
function errMsg(r) { try { const j = JSON.parse(r.body); return (j.error && (j.error.message || j.error)) || j.message || r.body.slice(0, 160); } catch (e) { return (r.body || r.err || "").slice(0, 160); } }

async function discover(prov, key, adult) {
  const ck = prov + key; if (modelCache[ck]) return modelCache[ck];
  let list = [];
  try {
    if (prov === "gemini") {
      const r = await http(provBase("gemini") + "/models?pageSize=200", { headers: { "x-goog-api-key": key } }, 12000);
      if (r.status === 200) { const names = (JSON.parse(r.body).models || []).filter((m) => (m.supportedGenerationMethods || []).includes("generateContent")).map((m) => m.name.replace(/^models\//, "")).filter((n) => !/tts|image|live|embed|audio|vision|robotics|computer|learnlm|aqa/i.test(n));
        list = GEM_PREF.filter((m) => names.includes(m)); if (!list.length) list = names.filter((n) => /flash/i.test(n)).sort().reverse().slice(0, 4); }
    } else if (prov === "groq") {
      const pref = adult ? GROQ_ADULT : GROQ_PREF;
      const r = await http(provBase("groq") + "/models", { headers: { Authorization: "Bearer " + key } }, 12000);
      if (r.status === 200) { const ids = (JSON.parse(r.body).data || []).map((m) => m.id); list = pref.filter((m) => ids.includes(m)); if (!list.length) list = ids.filter((n) => /llama|qwen|gpt-oss|kimi|gemma|mixtral/i.test(n) && !/whisper|tts|guard|prompt|embed|orpheus|playai/i.test(n)).slice(0, 4); }
      else if (r.status === 401) return null;
    }
  } catch (e) { /* se usa la lista fija */ }
  if (!list.length) list = prov === "gemini" ? GEM_PREF.slice(0, 3) : prov === "groq" ? (adult ? GROQ_ADULT : GROQ_PREF).slice(0, 4) : OTHER_MODELS[prov] || [];
  return (modelCache[ck] = list);
}

async function callOnce(prov, key, model, sys, msgs, o) {
  const max = o.max + (thinky(model) ? 450 : 0);
  if (prov === "gemini") {
    const cats = ["HARM_CATEGORY_HARASSMENT", "HARM_CATEGORY_HATE_SPEECH", "HARM_CATEGORY_SEXUALLY_EXPLICIT", "HARM_CATEGORY_DANGEROUS_CONTENT"];
    const body = { systemInstruction: { parts: [{ text: sys }] }, contents: msgs.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.text || "…" }] })),
      safetySettings: cats.map((c) => ({ category: c, threshold: o.adult ? (c.endsWith("DANGEROUS_CONTENT") ? "BLOCK_MEDIUM_AND_ABOVE" : "BLOCK_NONE") : (c.endsWith("SEXUALLY_EXPLICIT") ? "BLOCK_MEDIUM_AND_ABOVE" : "BLOCK_ONLY_HIGH") })),
      generationConfig: { temperature: o.temp, topP: .95, maxOutputTokens: max + 600 } };
    const r = await http(provBase("gemini") + "/models/" + model + ":generateContent", { method: "POST", headers: { "x-goog-api-key": key, "Content-Type": "application/json" }, body: JSON.stringify(body) }, o.timeout);
    if (r.status !== 200) return { status: r.status, err: errMsg(r) };
    try { const j = JSON.parse(r.body); const c = j.candidates && j.candidates[0]; const t = c && c.content && c.content.parts ? c.content.parts.map((p) => p.text || "").join("") : ""; if (!t) return { status: 204, err: (j.promptFeedback && j.promptFeedback.blockReason) || (c && c.finishReason) || "vacío", refusal: true }; return { text: t }; } catch (e) { return { status: 500, err: "respuesta rara" }; }
  }
  const url = prov === "polli" ? POLLI : provBase(prov) + "/chat/completions";
  const headers = { "Content-Type": "application/json" }; if (key) headers.Authorization = "Bearer " + key;
  const body = { model, messages: [{ role: "system", content: sys }].concat(msgs.map((m) => ({ role: m.role, content: m.text || "…" }))), temperature: o.temp, max_tokens: max, top_p: .95 };
  if (prov === "polli") { body.model = "openai"; delete body.max_tokens; }
  if (prov === "groq" && /gpt-oss/.test(model)) body.reasoning_effort = "low";
  let r = await http(url, { method: "POST", headers, body: JSON.stringify(body) }, o.timeout);
  if (r.status === 400 && body.reasoning_effort) { delete body.reasoning_effort; r = await http(url, { method: "POST", headers, body: JSON.stringify(body) }, o.timeout); }
  if (r.status !== 200) return { status: r.status, err: errMsg(r) };
  try { const j = JSON.parse(r.body); const c = j.choices && j.choices[0]; const t = c && c.message ? (typeof c.message.content === "string" ? c.message.content : "") : ""; if (!t) return { status: 204, err: "vacío" }; return { text: t }; } catch (e) { return { status: 500, err: "respuesta rara" }; }
}

/* Cadena: Groq → OpenRouter → Cohere → AIHubMix → Gemini → Pollinations (sin llave). Llaves rotando; enfriamiento de 60 s si una se pasa de cuota. */
AG.complete = async function (sys, msgs, o) {
  o = Object.assign({ adult: false, max: 450, temp: 1.0, timeout: 35000, check: null }, o || {});
  const errs = []; let rejects = 0, lastRejected = null;
  const order = ["groq", "openrouter", "cohere", "aihubmix", "gemini"];
  const accept = (t) => { t = AG.clean(t); if (!t) return null; if (o.check && !o.json) { const why = o.check(t); if (why && rejects < 5) { rejects++; lastRejected = t; return null; } } return t; };
  for (const prov of order) {
    const keys = keyList(prov); if (!keys.length) continue;
    const tried = new Set();
    for (let n = 0; n < keys.length; n++) {
      const key = nextKey(prov, keys); if (!key || tried.has(key)) break; tried.add(key);
      const models = prov === "groq" || prov === "gemini" ? await discover(prov, key, o.adult) : OTHER_MODELS[prov];
      if (models === null) { cool[key] = Date.now() + 3600000; errs.push(AG.provName(prov) + " " + keyId(key) + ": llave no válida (401)"); continue; }
      let keyDead = false, tried429 = 0;
      for (const model of models.slice(0, 5)) {
        const r = await callOnce(prov, key, model, sys, msgs, o);
        if (r.text) { const t = accept(r.text); if (t) return { text: t, via: AG.provName(prov) + " · " + model.split("/").pop() }; continue; }
        errs.push(AG.provName(prov) + " " + keyId(key) + " (" + model + "): " + r.status + " " + String(r.err || "").slice(0, 110));
        if (r.status === 401 || r.status === 403) { cool[key] = Date.now() + 3600000; keyDead = true; break; }
        if (r.status === 429) { tried429++; continue; }   /* el límite es POR MODELO: pruebo otro modelo con la misma llave */
        if (r.status === 0) { break; }
      }
      if (tried429 >= 3) cool[key] = Date.now() + 60000;
      if (keyDead) continue;
    }
  }
  if (AG.cfg().polli_text) {
    const r = await callOnce("polli", "", "openai", sys, msgs, Object.assign({}, o, { timeout: 45000 }));
    if (r.text) { const t = accept(r.text); if (t) return { text: t, via: "Pollinations (sin llave)" }; } else errs.push("Pollinations: " + r.status + " " + (r.err || ""));
  }
  if (lastRejected) return { text: AG.clean(lastRejected), via: "filtro", rejected: true };
  const e = new Error(errs.length ? errs.slice(-4).join("\n") : "No hay llaves puestas y Pollinations está apagado."); e.errs = errs; throw e;
};

AG.testKey = async function (prov, key) {
  try {
    if (prov === "gemini") { const r = await http(provBase("gemini") + "/models?pageSize=1", { headers: { "x-goog-api-key": key } }, 12000); return r.status === 200 ? "✅ sirve" : "❌ " + r.status + " " + errMsg(r); }
    const base = provBase(prov); const r = await http(base + "/models", { headers: { Authorization: "Bearer " + key } }, 12000);
    return r.status === 200 ? "✅ sirve" : r.status === 0 ? "⚠️ no pude conectar (" + r.err + ")" : "❌ " + r.status + " " + errMsg(r);
  } catch (e) { return "❌ " + e.message; }
};

/* ---------- investigar (Wikipedia + DuckDuckGo, sin llaves) ---------- */
AG.webSearch = async function (q) {
  const sources = []; let out = "";
  try { const r = await http("https://api.duckduckgo.com/?q=" + encodeURIComponent(q) + "&format=json&no_html=1&skip_disambig=1&t=alfredog", {}, 8000);
    if (r.status === 200) { const d = JSON.parse(r.body); if (d.AbstractText) { out += "• " + (d.Heading || q) + ": " + d.AbstractText + "\n"; if (d.AbstractURL) sources.push(d.AbstractURL); } else if (d.Answer) out += "• " + d.Answer + "\n"; } } catch (e) { }
  for (const lang of ["es", "en"]) {
    try {
      const r = await http("https://" + lang + ".wikipedia.org/w/api.php?action=query&list=search&srsearch=" + encodeURIComponent(q) + "&srlimit=3&format=json&origin=*", {}, 9000);
      if (r.status !== 200) continue; const hits = (JSON.parse(r.body).query || {}).search || []; if (!hits.length) continue;
      const ids = hits.map((h) => h.pageid).join("|");
      const r2 = await http("https://" + lang + ".wikipedia.org/w/api.php?action=query&prop=extracts|info&inprop=url&exintro=1&explaintext=1&exchars=900&pageids=" + ids + "&format=json&origin=*", {}, 9000);
      if (r2.status !== 200) continue; const pages = (JSON.parse(r2.body).query || {}).pages || {};
      for (const h of hits) { const pg = pages[h.pageid]; if (pg && pg.extract) { out += "• " + pg.title + ": " + pg.extract + "\n"; sources.push(pg.fullurl); } }
      if (out) break;
    } catch (e) { }
  }
  return { text: out, sources };
};

/* ---------- fotos ---------- */
const blobToData = (b) => new Promise((res) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(b); });
async function urlToData(url, headers, ms) {
  const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), ms || 70000);
  try { const r = await fetch(url, { headers: headers || {}, signal: ctl.signal }); if (!r.ok || !(r.headers.get("content-type") || "").startsWith("image/")) return null; return await blobToData(await r.blob()); } catch (e) { return null; } finally { clearTimeout(to); }
}
async function avatarB64() { const r = await fetch("img/avatar-s.jpg"); const d = await blobToData(await r.blob()); return d.split(",")[1]; }
const GEM_IMG = ["gemini-3.1-flash-image", "gemini-2.5-flash-image", "gemini-3.1-flash-lite-image", "gemini-3.1-flash-image-preview"];
async function gemImageModels(key) {
  const r = await http(provBase("gemini") + "/models?pageSize=200", { headers: { "x-goog-api-key": key } }, 12000); if (r.status !== 200) return GEM_IMG;
  try { const names = JSON.parse(r.body).models.filter((m) => (m.supportedGenerationMethods || []).includes("generateContent")).map((m) => m.name.replace(/^models\//, "")).filter((n) => /image/i.test(n) && !/pro|preview-image-gen/i.test(n));
    const pref = GEM_IMG.filter((m) => names.includes(m)); return pref.length ? pref : names.slice(0, 3).length ? names.slice(0, 3) : GEM_IMG; } catch (e) { return GEM_IMG; }
}
/* AI Horde: gratis, sin llave (anónimo), cola comunitaria: tarda de 1 a 4 min. 512x512 (más grande pide kudos). */
async function hordePhoto(prompt) {
  const H = { apikey: "0000000000", "Content-Type": "application/json", "Client-Agent": "alfredog:1.0:alfredo829-dot" };
  const body = { prompt: prompt.slice(0, 700) + " ### nsfw, nude, naked, child, minor, beard, mustache, deformed, extra fingers, text, watermark, cartoon", params: { n: 1, width: 512, height: 512, steps: 20, cfg_scale: 7, sampler_name: "k_euler_a", karras: true }, nsfw: false, censor_nsfw: true, r2: true, shared: false };
  let r = await http("https://aihorde.net/api/v2/generate/async", { method: "POST", headers: H, body: JSON.stringify(body) }, 20000); if (r.status !== 202) return null;
  let id; try { id = JSON.parse(r.body).id; } catch (e) { return null; } const t0 = Date.now();
  while (Date.now() - t0 < 300000) {
    await new Promise((x) => setTimeout(x, 4500)); const s = await http("https://aihorde.net/api/v2/generate/check/" + id, { headers: H }, 15000);
    if (s.status !== 200) continue; let j; try { j = JSON.parse(s.body); } catch (e) { continue; }
    if (AG.onPhotoProgress) AG.onPhotoProgress(j.processing ? "AlfredoG está tomando la foto…" : "AlfredoG está tomando la foto… (cola " + (j.queue_position || "?") + ", puede tardar unos minutos)");
    if (j.faulted) return null; if (j.done) break;
  }
  const s = await http("https://aihorde.net/api/v2/generate/status/" + id, { headers: H }, 20000); if (s.status !== 200) return null;
  try { const g = JSON.parse(s.body).generations[0]; if (!g || g.censored) return null; const ir = await fetch(g.img); if (!ir.ok) return null; return await blobToData(await ir.blob()); } catch (e) { return null; }
}
AG.makePhoto = async function (prompt, him) {   // devuelve dataURL o null
  const c = AG.cfg(); const seed = Math.floor(Math.random() * 1e6);
  const gkeys = keyList("gemini").concat([c.voz_key].filter(Boolean));
  if (c.photo_engine === "gemini" || (c.photo_engine === "auto" && gkeys.length)) {
    const keys = gkeys;
    for (const key of keys) for (const model of (await gemImageModels(key)).slice(0, 3)) {
      const parts = [{ text: (him ? "Generate a photo of this same man (keep his face, glasses, hair and look from the reference image). " : "") + prompt }];
      if (him) parts.unshift({ inlineData: { mimeType: "image/jpeg", data: await avatarB64() } });
      const r = await http(provBase("gemini") + "/models/" + model + ":generateContent", { method: "POST", headers: { "x-goog-api-key": key, "Content-Type": "application/json" }, body: JSON.stringify({ contents: [{ role: "user", parts }], generationConfig: { responseModalities: ["IMAGE", "TEXT"] } }) }, 70000);
      if (r.status === 200) { try { const ps = JSON.parse(r.body).candidates[0].content.parts; const im = ps.find((p) => p.inlineData || p.inline_data); const d = im.inlineData || im.inline_data; if (d) return "data:" + (d.mimeType || d.mime_type || "image/png") + ";base64," + d.data; } catch (e) { } }
      if (r.status === 429 || r.status === 403 || r.status === 401) break;
    }
  }
  if (c.photo_engine === "auto" || c.photo_engine === "horde") { const d = await hordePhoto(prompt); if (d) return d; if (c.photo_engine === "horde") return null; }
  if (c.img_url && c.photo_engine === "link") {
    const u = c.img_url + (c.img_url.includes("?") ? "&" : "?") + "prompt=" + encodeURIComponent(prompt) + "&w=768&h=1152&seed=" + seed;
    const d = await urlToData(u, c.img_token ? { "X-App-Token": c.img_token } : {}); if (d) return d;
  }
  if (c.photo_engine === "gemini" && gkeys.length) return null;
  const pol = "https://image.pollinations.ai/prompt/" + encodeURIComponent(prompt) + "?width=768&height=1152&nologo=true&seed=" + seed;
  for (let i = 0; i < 2; i++) { const d = await urlToData(pol); if (d) return d; await new Promise((r) => setTimeout(r, 4000)); }
  return null;
};

/* ---------- voz (Gemini TTS con voz diseñada; respaldo: voz del navegador) ---------- */
const V = { API: provBase("gemini"), MODEL: "gemini-3.8-flash-tts", ALT: "gemini-3.8-flash-lite-tts",
  DESC: "Voz masculina de veinticuatro años, relajada y cálida, acento mexicano de barrio sin exagerar, con modismos propios que suenan naturales, entrega bromista y tranquila, un poco rasposa y grave en las risas, habla directa, sincera y cariñosa. Suena como una persona real platicando por nota de voz.",
  SOFT: "Voz masculina de veinticuatro años, relajada y amable, acento mexicano natural, entrega tranquila con intención, timbre cálido y grave, habla directa y sincera. Suena como una persona real platicando por nota de voz.",
  FALLBACK: "Charon" };
const sha = async (s) => { const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)); return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("").slice(0, 24); };
AG.voiceKey = () => { const c = AG.cfg(); return (c.voz_key || "").trim() || keyList("gemini")[0] || ""; };
AG.voiceClean = (t) => (t || "").replace(/\[[^\]]*\]/g, "").replace(/https?:\/\/\S+/g, "").replace(/[*_~\`#>]/g, "").replace(/\p{Extended_Pictographic}\uFE0F?/gu, "").replace(/\s+/g, " ").trim();
function wav(pcm, rate) { const b = new ArrayBuffer(44 + pcm.length), v = new DataView(b); const s = (o, t) => { for (let i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)); };
  s(0, "RIFF"); v.setUint32(4, 36 + pcm.length, true); s(8, "WAVE"); s(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); s(36, "data"); v.setUint32(40, pcm.length, true); new Uint8Array(b, 44).set(pcm); return new Blob([b], { type: "audio/wav" }); }
async function createVoice(key) {
  for (const desc of [V.DESC, V.SOFT, V.DESC]) {
    const r = await http(V.API + "/voices", { method: "POST", headers: { "x-goog-api-key": key, "Content-Type": "application/json" }, body: JSON.stringify({ store: true, voice: { model: V.MODEL, type: "prompted", display_name: "AlfredoG", gender: "male", language_code: "es-MX", prompted: { input: desc } } }) }, 30000);
    if (r.status === 200) { try { const id = JSON.parse(r.body).id; if (id) return id; } catch (e) { } }
    if (!(r.status === 400 && /safety|flagged/i.test(r.body))) break;
  }
  return null;
}
async function ttsCall(key, model, voiceCfg, text) {
  return http(V.API + "/models/" + model + ":generateContent", { method: "POST", headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
    body: JSON.stringify({ contents: [{ role: "user", parts: [{ text }] }], generationConfig: { responseModalities: ["AUDIO"], speechConfig: Object.assign({ languageCode: "es-MX" }, { voiceConfig: voiceCfg }) } }) }, 60000);
}
/* devuelve Blob wav o lanza Error con mensaje corto */
AG.geminiSpeech = async function (text) {
  const key = AG.voiceKey(); if (!key) throw new Error("sin llave");
  const h = await sha("v1|" + text); const cached = await AG.IDB.get("audio", h); if (cached) return cached;
  const kh = await sha(key); let vid = LS.get("voz_" + kh, null), tried = false, last = null;
  for (const model of [V.MODEL, V.ALT]) {
    let r;
    if (vid) { r = await ttsCall(key, model, { voice: vid }, text); }
    if ((!vid || (r && (r.status === 404 || r.status === 400 || r.status === 403) && /voice/i.test(r.body))) && !tried) { tried = true; const nid = await createVoice(key); if (nid) { vid = nid; LS.set("voz_" + kh, nid); r = await ttsCall(key, model, { voice: vid }, text); } }
    if (!r || r.status !== 200) r = await ttsCall(key, model, { prebuiltVoiceConfig: { voiceName: V.FALLBACK } }, text);
    last = r;
    if (r.status === 200) {
      try { const part = JSON.parse(r.body).candidates[0].content.parts.find((p) => p.inlineData || p.inline_data); const d = part.inlineData || part.inline_data; const mime = (d.mimeType || d.mime_type || "").toLowerCase();
        const bin = atob(d.data); const u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
        let blob; if (/l16|pcm/.test(mime)) { const m = /rate=(\d+)/.exec(mime); blob = wav(u8, m ? +m[1] : 24000); } else blob = new Blob([u8], { type: mime || "audio/wav" });
        await AG.IDB.put("audio", h, blob); return blob; } catch (e) { throw new Error("audio raro"); }
    }
    if (!(r.status === 429 || r.status >= 500 || r.status === 404)) break;
  }
  throw new Error(last && last.status === 429 ? "se acabó la cuota gratis de voz de hoy" : "no se pudo (" + (last ? last.status : "?") + ")");
};
})();
