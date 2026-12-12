/* AlfredoG · interfaz y lógica del chat (puerto web de Kira AI v1.5.4) */
"use strict";
(function () {
const AG = window.AG, LS = AG.LS, pick = AG.pick;
const $ = (id) => document.getElementById(id);
const el = (tag, attrs, ...kids) => { const n = document.createElement(tag); for (const k in (attrs || {})) { if (k === "class") n.className = attrs[k]; else if (k === "text") n.textContent = attrs[k]; else if (k.startsWith("on")) n.addEventListener(k.slice(2), attrs[k]); else if (attrs[k] !== false && attrs[k] != null) n.setAttribute(k, attrs[k] === true ? "" : attrs[k]); } for (const kid of kids.flat()) if (kid != null) n.append(kid.nodeType ? kid : document.createTextNode(kid)); return n; };
const S = { items: [], busy: false, game: null, gameN: 0, sinceMem: 0, idleT: null, idleSent: false, regenFor: null, utl: new Map(), playing: null, audio: null };
AG.S = S;

/* ---------- utilidades ---------- */
function toast(t, ms) { const n = $("toast"); n.textContent = t; n.classList.remove("hidden"); clearTimeout(toast.t); toast.t = setTimeout(() => n.classList.add("hidden"), ms || 2600); }
function burst(emoji, n) { const b = $("burst"); for (let i = 0; i < (n || 6); i++) { const s = el("span", { text: emoji }); s.style.left = 8 + Math.random() * 80 + "%"; s.style.setProperty("--r", (Math.random() * 60 - 30) + "deg"); s.style.animationDelay = i * 90 + "ms"; b.append(s); setTimeout(() => s.remove(), 2800 + i * 90); } }
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const fmtTime = (t) => new Date(t).toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" });
const norm = (s) => (s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const cfg = () => AG.cfg();
const saveChat = () => LS.set("chat", S.items.slice(-400));
function applyTheme() { document.body.className = "theme-" + (cfg().theme || "ambar"); const m = { ambar: "#1b130d", noche: "#0e1420", bosque: "#0f1812", vino: "#1a0d12", gris: "#141414" }; document.querySelector('meta[name=theme-color]').content = m[cfg().theme] || "#1b130d"; }
function openSheet(title, body) { $("sheet-title").textContent = title; const b = $("sheet-body"); b.replaceChildren(); [].concat(body).forEach((x) => b.append(x)); $("sheet").classList.remove("hidden"); b.scrollTop = 0; }
function closeSheet() { $("sheet").classList.add("hidden"); }
function ask(title, text, buttons) { const box = el("div", {}, el("p", { text }), el("div", {}, buttons.map((b) => el("button", { class: "btn " + (b.cls || ""), text: b.t, onclick: () => { closeSheet(); b.f && b.f(); } })))); openSheet(title, box); }

/* ---------- perfil local (sin gastar IA) ---------- */
const SWEAR = /\b(wey|g[uü]ey|pedo|verga|chingad\w*|pinche|cabr[oó]n|puto|puta|mames|culero|pendej\w*|alv|madres)\b/gi;
const NAMEQ = /\b(?:me llamo|mi nombre es|ll[aá]mame|dime)\s+([A-ZÁÉÍÓÚÑa-záéíóúñ]{2,15})(?![A-Za-zÁÉÍÓÚÑáéíóúñ])/i;
function updateProfile(text) {
  const pr = LS.get("profile", {}); pr._n = (pr._n || 0) + 1; pr._len = (pr._len || 0) + text.length; pr._sw = (pr._sw || 0) + (text.match(SWEAR) || []).length; pr._emo = (pr._emo || 0) + (text.match(/\p{Extended_Pictographic}/gu) || []).length;
  const m = NAMEQ.exec(text); if (m && !/^(que|qué|como|cómo|algo|eso|wey|cuando|cuándo|donde|dónde|cual|cuál|quien|quién|tu|tú|la|el|lo)$/i.test(m[1])) pr.apodo = m[1][0].toUpperCase() + m[1].slice(1);
  const avg = pr._len / pr._n, sw = pr._sw / pr._n, er = pr._emo / pr._n;
  pr.largo = avg < 40 ? "corto" : avg < 120 ? "medio" : "largo"; pr.groserias = sw > .6 ? "muchas" : sw > .15 ? "pocas" : "casi no"; pr.emojis = er > .8 ? "muchos" : er > .15 ? "pocos" : "casi no"; pr.tono = AG.detectTone(text);
  LS.set("profile", pr);
}
const profileText = () => { const p = LS.get("profile", {}); if ((p._n || 0) < 3) return ""; return "\nLo que ya sabes de ella (úsalo natural, NUNCA digas que tienes notas o un perfil):" + (p.apodo ? "\n- le gusta que le digan: " + p.apodo : "") + "\n- escribe mensajes " + p.largo + ", groserías: " + p.groserias + ", emojis: " + p.emojis; };
/* límites y gustos (aprendidos y editables) */
const limits = () => Object.assign({ no: [], likes: [] }, LS.get("limits", {}));
const L_NO = /\bno (?:me gusta|quiero) (?:el |la |los |las |que )?(.{2,40})/i, L_YES = /\bme (?:encanta|gusta) (?:el |la |los |las |que )?(.{2,40})/i;
function addTo(a, s) { s = (s || "").replace(/[.!?¡¿,;]+$/, "").trim().slice(0, 40); if (!s) return false; if (a.some((x) => x.toLowerCase() === s.toLowerCase())) return false; if (a.length >= 12) a.shift(); a.push(s); return true; }
function learnLimits(t) { const l = limits(); let ch = false, m; if ((m = L_NO.exec(t))) ch = addTo(l.no, m[1]) || ch; if (/^\s*(para|detente|alto|basta|ya basta)[.!]*\s*$/i.test(t)) ch = addTo(l.no, "seguir cuando diga \"para\"") || ch; if ((m = L_YES.exec(t)) && !L_NO.test(t)) ch = addTo(l.likes, m[1]) || ch; if (ch) LS.set("limits", l); }
function limitsText() { const l = limits(), c = cfg(); let s = ""; if (c.adult) s += "\nIntensidad que ella quiere: " + c.intensity + "/10 (1 = tranqui y romántico, 10 = sin frenos dentro de las reglas duras)."; if (l.no.length) s += "\nCosas que NO le gustan (respétalas siempre): " + l.no.join(", ") + "."; if (l.likes.length) s += "\nCosas que le encantan: " + l.likes.join(", ") + "."; return s; }
/* recuerdos */
const mems = () => LS.get("mem", []); const autoMems = () => LS.get("automem", []);
function addMem(t) { const l = mems(); l.push({ id: uid(), c: t.trim(), t: Date.now() }); while (l.length > 100) l.shift(); LS.set("mem", l); }
const MEMCMD = /^\s*(?:alfredo\s?g)[,\s]+recuerda\s*(?:que|:)?\s*:?\s*([\s\S]{3,1000})$/i;
function memText() {
  let s = ""; const m = mems(); if (m.length) s += "\nCosas que ella te pidió que recuerdes (úsalas natural, solo si vienen al caso; no digas que tienes una lista):\n" + m.map((x) => "- " + x.c).join("\n");
  const a = autoMems(); if (a.length) s += "\nCosas que te ha contado antes (retómalas natural de vez en cuando, como compa que se acuerda; sin decir que tienes una lista):" + a.slice(-8).map((x) => "\n- " + x.m).join(""); return s;
}
async function extractMemories() {
  S.sinceMem = 0; const last = S.items.filter((i) => i.role !== "system" && i.text).slice(-10); if (last.length < 4) return;
  const c = cfg(); const tr = last.map((i) => (i.role === "user" ? c.nombre : "AlfredoG") + ": " + i.text).join("\n");
  const sys = "Eres un extractor de datos. Lee la conversación y devuelve SOLO un JSON válido, sin texto extra, con esta forma: {\"hechos\":[],\"le_gusta\":[],\"no_le_gusta\":[]}. \"hechos\": datos estables y útiles que " + c.nombre + " contó de sí misma (familia, trabajo, escuela, mascotas, gustos, planes, nombres, fechas), cada uno una frase corta en español (máx. 100 caracteres), sin repetir lo obvio. \"le_gusta\" y \"no_le_gusta\": cosas sueltas (máx. 40 caracteres). Si no hay nada nuevo, listas vacías. Máximo 3 hechos.";
  try {
    const r = await AG.complete(sys, [{ role: "user", text: tr }], { max: 260, temp: .2, json: true, timeout: 25000 });
    const m = /\{[\s\S]*\}/.exec(r.text); if (!m) return; const j = JSON.parse(m[0]); const a = autoMems(); let ch = false;
    for (const h of (j.hechos || []).slice(0, 3)) { const t = String(h).trim().slice(0, 110); if (t.length < 6) continue; if (a.some((x) => norm(x.m) === norm(t) || norm(x.m).includes(norm(t)) || norm(t).includes(norm(x.m)))) continue; a.push({ m: t, t: Date.now() }); ch = true; }
    while (a.length > 30) a.shift(); if (ch) LS.set("automem", a);
    const l = limits(); let c2 = false; for (const x of (j.le_gusta || []).slice(0, 2)) c2 = addTo(l.likes, String(x)) || c2; for (const x of (j.no_le_gusta || []).slice(0, 2)) c2 = addTo(l.no, String(x)) || c2; if (c2) LS.set("limits", l);
  } catch (e) { /* silencioso: es de fondo */ }
}

/* ---------- prompt ---------- */
function curMood() { const c = cfg(); return c.mood === "auto" ? (c.autoMood || "travieso") : c.mood; }
function systemPrompt(tone) {
  const c = cfg(), mood = curMood(), sp = AG.spec(mood), pr = LS.get("profile", {});
  let s = AG.persona(c.nombre) + "\nElla se llama " + c.nombre + (pr.apodo ? " (le gusta que le digan " + pr.apodo + ")" : "") + ". Ahorita es " + new Date().toLocaleString("es-MX", { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" }) + " en su zona.";
  if (c.persona_extra.trim()) s += "\nDetalles extra de tu personalidad que ella escribió (aplícalos sin romper las reglas duras ni la regla de HONESTIDAD): " + c.persona_extra.trim();
  if (c.adult) s += AG.ADULT; if (c.adult && c.intense) s += AG.INTENSE;
  s += "\nTU HUMOR DE HOY" + (c.mood === "auto" ? " (te salió natural de la plática)" : "") + " (manda sobre tu vocabulario, el largo, los emojis y el tono, y se nota en TODO): " + sp.card + "\nAHORITA " + AG.EYES(mood) + " porque andas " + sp.label.toLowerCase() + ".";
  if (c.adult && sp.plus18) s += " " + sp.plus18; if (sp.shots) s += "\nAsí suena este humor (NO lo copies literal):\n" + sp.shots;
  s += AG.toneText(tone, c.adult) + limitsText() + profileText() + memText();
  if (S.game) s += "\nJUEGO ACTIVO (síguelo hasta que ella diga que ya no quiere jugar): " + S.game[4] + " " + sp.game;
  return s;
}
function buildMsgs(hidden) {
  const out = []; const from = Math.max(0, S.items.length - 24);
  for (let i = from; i < S.items.length; i++) { const it = S.items[i]; if (it.role === "system") continue; let tx = it.img ? "(le mandaste una foto" + (it.via && /foto de/i.test(it.via) ? " tuya" : "") + ")" + (it.text ? " " + it.text : "") : it.text; if (!tx) continue; out.push({ role: it.role, text: tx }); }
  if (hidden) out.push({ role: "user", text: hidden });
  while (out.length && out[0].role !== "user") out.shift();
  for (let i = out.length - 1; i > 0; i--) if (out[i].role === out[i - 1].role) { out[i - 1] = { role: out[i].role, text: out[i - 1].text + "\n" + out[i].text }; out.splice(i, 1); }
  if (out.length && out[out.length - 1].role === "assistant") out.push({ role: "user", text: "(sigue la plática)" });
  return out;
}

/* ---------- burbujas ---------- */
const urls = new Map();
async function imgURL(key) { if (urls.has(key)) return urls.get(key); const d = await AG.IDB.get("img", key); if (!d) return null; urls.set(key, d); return d; }
function bubbleEl(it) {
  const me = it.role === "user", sys = it.role === "system";
  const b = el("div", { class: "bubble" });
  if (it.img) { const holder = el("div"); if (it.pending) holder.append(el("div", { class: "photo-wait" }, el("div", { class: "spin" }), el("span", { text: "AlfredoG está tomando la foto…" }))); else { const im = el("img", { class: "photo", alt: "foto", loading: "lazy" }); imgURL(it.img).then((d) => { if (d) { im.src = d; im.onclick = () => openViewer(it); } else im.replaceWith(el("div", { class: "src", text: "(la foto ya no está en este navegador)" })); }); holder.append(im); } b.append(holder); }
  if (it.text) b.append(el("span", { text: it.text }));
  if (it.src) b.append(el("div", { class: "src", text: "🔎 fuente: " + it.src }));
  const meta = el("div", { class: "meta" });
  if (!sys) { if (!me && it.text && AG.voiceClean(it.text)) { const v = el("button", { text: "🔊", "aria-label": "Escuchar", "data-v": it.id, onclick: () => speak(it) }); meta.append(v); } meta.append(el("span", { text: fmtTime(it.t) })); meta.append(el("button", { text: "⋯", "aria-label": "Más", onclick: (e) => { e.stopPropagation(); msgActions(it); } })); }
  b.append(meta); if (it.reac) b.append(el("span", { class: "reac", text: it.reac }));
  let pressT; b.addEventListener("touchstart", () => { pressT = setTimeout(() => { if (!sys) msgActions(it); }, 550); }, { passive: true }); ["touchend", "touchmove", "touchcancel"].forEach((ev) => b.addEventListener(ev, () => clearTimeout(pressT), { passive: true }));
  b.addEventListener("contextmenu", (e) => { e.preventDefault(); if (!sys) msgActions(it); });
  const row = el("div", { class: "row " + (me ? "me" : sys ? "sys" : "ag"), "data-id": it.id }, b); if (it.reac && me) row.style.marginBottom = "10px"; return row;
}
function scrollDown(smooth) { const l = $("list"); l.style.scrollBehavior = smooth ? "smooth" : "auto"; l.scrollTop = l.scrollHeight; }
function addItem(role, text, via, extra) { const it = Object.assign({ id: uid(), role, text: text || "", via: via || null, t: Date.now() }, extra || {}); S.items.push(it); if (!it.pending) saveChat(); $("list").append(bubbleEl(it)); scrollDown(true); return it; }
function rerender(it) { const old = $("list").querySelector('[data-id="' + it.id + '"]'); const nw = bubbleEl(it); if (old) old.replaceWith(nw); else $("list").append(nw); }
function renderAll() { const l = $("list"); l.replaceChildren(); S.items.forEach((it) => l.append(bubbleEl(it))); scrollDown(false); }
function removeItem(it) { const i = S.items.indexOf(it); if (i >= 0) S.items.splice(i, 1); const n = $("list").querySelector('[data-id="' + it.id + '"]'); if (n) n.remove(); if (it.img) AG.IDB.del("img", it.img).catch(() => { }); saveChat(); }
function setBusy(b, label) { S.busy = b; $("typing").classList.toggle("hidden", !b); $("typing-t").textContent = label || "AlfredoG está escribiendo…"; $("send").disabled = false; refreshStatus(); if (b) scrollDown(true); }
function refreshStatus() { const c = cfg(), m = curMood(), sp = AG.MOODS[m] || AG.MOODS.travieso; $("status").textContent = S.busy ? "escribiendo…" : "en línea · ánimo " + sp.label.toLowerCase() + " " + sp.e + (c.adult ? " · +18" : "") + (S.game ? " · 🎮" : ""); }

/* ---------- acciones de mensaje ---------- */
function msgActions(it) {
  const acts = [];
  if (it.text) { acts.push(["📋 Copiar", () => navigator.clipboard.writeText(it.text).then(() => toast("Copiado"), () => toast("No pude copiar"))]);
    acts.push(["📤 Compartir", () => shareText(it.text)]); acts.push(["💛 Guardar como recuerdo", () => { addMem(it.text); toast("Guardado en recuerdos 💛"); burst("💛", 6); }]); }
  if (it.role === "assistant" && it.text && AG.voiceClean(it.text)) acts.push(["🔊 Escuchar", () => speak(it)]);
  if (it.img && !it.pending) acts.push(["💾 Guardar foto", () => saveImage(it)]);
  if (it.role === "assistant" && isLastAg(it)) acts.push(["↻ Otra respuesta", () => regenerate()]);
  acts.push(["🗑 Borrar mensaje", () => removeItem(it)]);
  openSheet("Mensaje", acts.map(([t, f]) => el("button", { class: "list-item", text: t, onclick: () => { closeSheet(); f(); } })));
}
const isLastAg = (it) => { for (let i = S.items.length - 1; i >= 0; i--) { if (S.items[i].role === "system") continue; return S.items[i] === it || (S.items[i].role === "assistant" && it.role === "assistant" && !S.items.slice(i + 1).some((x) => x.role === "user")); } return false; };
async function shareText(t) { try { if (navigator.share) await navigator.share({ text: t }); else { await navigator.clipboard.writeText(t); toast("Copiado (tu navegador no comparte)"); } } catch (e) { } }
function openViewer(it) { imgURL(it.img).then((d) => { if (!d) return; $("viewer-img").src = d; $("viewer").classList.remove("hidden"); $("viewer-save").onclick = () => saveImage(it); }); }
async function saveImage(it) { const d = await imgURL(it.img); if (!d) return toast("Todavía está cargando…"); const a = el("a", { href: d, download: "alfredog_" + Date.now() + (/png/.test(d.slice(0, 20)) ? ".png" : ".jpg") }); document.body.append(a); a.click(); a.remove(); toast("Guardada en tus descargas 💾"); }

/* ---------- voz (🔊) ---------- */
function stopAudio() { if (S.audio) { try { S.audio.pause(); } catch (e) { } S.audio = null; } try { speechSynthesis.cancel(); } catch (e) { } if (S.playing) { setVBtn(S.playing, "🔊"); S.playing = null; } }
function setVBtn(id, t) { document.querySelectorAll('[data-v="' + id + '"]').forEach((b) => (b.textContent = t)); }
async function speak(it) {
  if (S.playing === it.id) return stopAudio(); stopAudio(); S.playing = it.id; setVBtn(it.id, "⏳");
  const text = AG.voiceClean(it.text); if (!text) { S.playing = null; setVBtn(it.id, "🔊"); return; }
  const c = cfg(); let err = null;
  if (AG.voiceKey()) { try { const blob = await AG.geminiSpeech(text); if (S.playing !== it.id) return; const a = new Audio(URL.createObjectURL(blob)); S.audio = a; a.onended = () => { if (S.playing === it.id) { S.playing = null; S.audio = null; setVBtn(it.id, "🔊"); } }; setVBtn(it.id, "⏹"); await a.play(); return; } catch (e) { err = e.message; if (S.playing !== it.id) return; } }
  if (c.voz_browser && "speechSynthesis" in window) {
    const u = new SpeechSynthesisUtterance(text); const vs = speechSynthesis.getVoices(); u.lang = "es-MX"; const v = vs.find((x) => /es[-_]MX/i.test(x.lang) && /male|hombre|jorge|diego|carlos|juan/i.test(x.name)) || vs.find((x) => /es[-_]MX/i.test(x.lang)) || vs.find((x) => /^es/i.test(x.lang)); if (v) u.voice = v; u.rate = 1.02;
    u.onend = u.onerror = () => { if (S.playing === it.id) { S.playing = null; setVBtn(it.id, "🔊"); } }; setVBtn(it.id, "⏹"); speechSynthesis.speak(u); if (err) toast("Voz de Gemini no disponible (" + err + "). Uso la del navegador."); return;
  }
  S.playing = null; setVBtn(it.id, "🔊"); toast(err ? "No pude: " + err : "Pon una llave de Gemini en Ajustes → 🔊 Voz para escucharlo");
}

/* ---------- micrófono ---------- */
function setupMic() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition; if (!SR) return; const mic = $("mic"); mic.classList.remove("hidden"); let rec = null, on = false, base = "";
  mic.onclick = () => {
    if (on) { rec && rec.stop(); return; }
    rec = new SR(); rec.lang = "es-MX"; rec.interimResults = true; rec.continuous = false; base = $("input").value ? $("input").value + " " : "";
    rec.onstart = () => { on = true; mic.classList.add("mic-on"); }; rec.onend = () => { on = false; mic.classList.remove("mic-on"); if (cfg().mic_send && $("input").value.trim()) sendTyped(); };
    rec.onerror = (e) => { toast(e.error === "not-allowed" ? "Dale permiso al micrófono en tu navegador" : "No te alcancé a oír (" + e.error + ")"); };
    rec.onresult = (e) => { let t = ""; for (const r of e.results) t += r[0].transcript; $("input").value = base + t; autoGrow(); };
    try { rec.start(); } catch (e) { toast("No pude abrir el micrófono"); }
  };
}

/* ---------- fotos por chat ---------- */
async function doPhoto(prompt, him) {
  const key = "p" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  const it = addItem("assistant", "", him ? "foto de AlfredoG" : "imagen", { img: key, pending: true }); burst("📸", 5); setBusy(true, "AlfredoG está tomando la foto…"); AG.onPhotoProgress = (t) => { if (S.busy) $("typing-t").textContent = t; };
  let d = null; try { d = await AG.makePhoto(prompt, him); if (!d) { await sleep(2000); d = await AG.makePhoto(prompt, him); } } catch (e) { }
  AG.onPhotoProgress = null; setBusy(false);
  if (!d) { removeItemSilent(it); addItem("assistant", pick(AG.PHOTO_FAIL), "imagen falló"); return false; }
  try { await AG.IDB.put("img", key, d); } catch (e) { }
  urls.set(key, d); delete it.pending; it.text = pick(him ? AG.PHOTO_HIM : AG.PHOTO_OTHER); saveChat(); rerender(it); scrollDown(true); return true;
}
function removeItemSilent(it) { const i = S.items.indexOf(it); if (i >= 0) S.items.splice(i, 1); const n = $("list").querySelector('[data-id="' + it.id + '"]'); if (n) n.remove(); }

/* ---------- enviar / responder ---------- */
const GAME_OFF = /\b(ya no (quiero )?jugar|terminar? (el )?juego|otro (tema|juego)|basta de juego|ya basta)\b/i;
function sendTyped() { const t = $("input").value.trim(); if (!t || S.busy) return; $("input").value = ""; autoGrow(); send(t); }
async function send(text, o) {
  o = o || {}; if (S.busy) return; clearTimeout(S.idleT); S.idleSent = false; stopAudio();
  const c = cfg(); let note = "", research = null;
  if (!o.hidden) {
    const um = addItem("user", text); S.sinceMem++; if (GAME_OFF.test(text)) { S.game = null; refreshStatus(); }
    const ph = AG.physical(text); if (ph) burst(ph, 7);
    const mc = MEMCMD.exec(text); if (mc) { addMem(mc[1]); note = "\n(Acabas de guardar esto como recuerdo: \"" + mc[1].trim() + "\". Confírmaselo natural y corto.)"; burst("💛", 6); }
    updateProfile(text); learnLimits(text); S.utl.set(um.id, 1);
    const g = AG.guard(text, c.adult); if (g) { await sleep(500); addItem("assistant", g, "filtro"); return; }
    if (c.mood === "auto") { const nm = AG.autoMood(text, c.autoMood); if (nm !== c.autoMood) { c.autoMood = nm; AG.saveCfg(c); } }
    const pr = AG.photoRequest(text);
    if (pr) { if (AG.photoBlocked(text + " " + pr.what)) { await sleep(600); addItem("assistant", pick(AG.PHOTO_NO), "filtro"); return; } S.lastPhotoReq = pr; return photoFlow(pr); }
    research = AG.researchQuery(text);
  }
  S.lastPhotoReq = null; if (S.game && ++S.gameN > 60) { S.game = null; S.gameN = 0; }
  await respond({ text: o.hidden ? "" : text, hidden: o.hidden, note, research });
}
async function photoFlow(pr) { const k = AG.photoPrompt(pr.what, pr.him); await sleep(500); if (Math.random() < .5) addItem("assistant", pick(AG.PHOTO_WAIT), "foto"); await doPhoto(k, pr.him); }
async function respond(ctx) {
  const c = cfg(); const mood = curMood(), sp = AG.spec(mood); const tone = AG.detectTone(ctx.text || ""); let extra = ctx.note || "", botQ = false, keepQ = false;
  if (!ctx.hidden) {
    extra += ctx.research ? "\nLargo de ESTA respuesta: 3 o 4 frases con lo más interesante de los datos, a tu estilo." : AG.lengthHint(mood, ctx.text);
    if (AG.asksIfBot(ctx.text)) { extra += AG.BOTQ_HINT; botQ = true; }
    if (Math.random() < 1 / 7) { extra += AG.leadHint(); keepQ = true; }
    const am = autoMems(); if (am.length && Math.random() < .2) extra += "\n(Si viene al caso, retoma esto que ella te contó antes, como compa que se acuerda: " + pick(am).m + ")";
  }
  const sys0 = systemPrompt(tone); const msgs = buildMsgs(ctx.hidden); if (!msgs.length) { return; }
  setBusy(true); const started = Date.now(); let res = null, err = null, srcs = [];
  if (ctx.research) { setBusy(true, "AlfredoG está investigando…"); const f = await AG.webSearch(ctx.research); srcs = f.sources;
    extra += f.text ? "\nINVESTIGASTE \"" + ctx.research + "\" EN INTERNET. Datos encontrados (úsalos, no inventes nada fuera de esto). Cuéntalo como AlfredoG: " + sp.research + "\n" + f.text : "\n(Buscaste \"" + ctx.research + "\" en internet y no salió nada claro o no hay conexión: dilo honesto y natural, y da lo que sepas sin inventar datos.)"; setBusy(true); }
  try { res = await AG.complete(sys0 + extra, msgs, { adult: c.adult, temp: sp.temp, max: sp.maxTok + (c.adult && c.intense ? 120 : 0), check: (t) => AG.bad(t, botQ) }); } catch (e) { err = e; }
  const wait = Math.max(0, 600 - (Date.now() - started)); await sleep(wait);
  if (!res) { setBusy(false); const el2 = addItem("system", "⚠️ No pude contestar:\n" + (err && err.message ? err.message : "error") + (err && /429/.test(err.message || "") ? "\n⏳ Se pasó del límite gratis por minuto. Espera ~1 minuto o agrega otra llave en ⋮ → Ajustes." : "") + "\nRevisa tus llaves en ⋮ → Ajustes (🧪 Probar mis llaves). Para reintentar toca ⋯ en tu último mensaje."); return; }
  await deliver(res, ctx, mood, keepQ, srcs);
}
async function deliver(res, ctx, mood, keepQ, srcs) {
  let t = res.text, reac = null; const m = /\[\s*r[ea]{1,2}c?\s*:\s*([^\]\n]{1,8})\]?/i.exec(t); if (m) reac = m[1].trim(); t = t.replace(/\[\s*(?:r[ea]{1,2}c?|sticker)\s*:[^\]\n]*\]?/ig, "").trim();
  let foto = null; const fm = AG.FOTO_TAG.exec(t); if (fm) foto = fm[1].trim(); t = t.replace(AG.FOTO_TAG_ANY, "").trim();
  const pr = S.lastPhotoReq || (ctx.text ? AG.photoRequest(ctx.text) : null); if (!pr || AG.photoBlocked((ctx.text || "") + " " + (foto || ""))) foto = null;
  const ex = AG.polish(t, mood, keepQ, ctx.research ? 2.6 : c2cap(mood)); let parts = ex ? AG.splitMsgs(ex) : [];
  if (pr && !foto && AG.IMAGINE.test(t)) { foto = pr.what; parts = parts.filter((p) => !AG.IMAGINE.test(p)); }
  if (!parts.length && !foto) parts = [pick(["jaja a ver, dime otra vez", "uy", "simón"])];
  if (reac) { const lu = [...S.items].reverse().find((x) => x.role === "user"); if (lu && !ctx.hidden) { lu.reac = reac; rerender(lu); } }
  const src = srcs && srcs.length ? [...new Set(srcs.map((u) => { try { return new URL(u).host; } catch (e) { return ""; } }).filter(Boolean))].join(", ") : null;
  for (let i = 0; i < parts.length; i++) {
    if (i > 0) { setBusy(true); await sleep(Math.min(1800, 350 + parts[i].length * 22)); }
    setBusy(false); const it = addItem("assistant", parts[i], res.via, i === parts.length - 1 && src ? { src } : {}); if (cfg().voz_auto) speak(it);
  }
  setBusy(false);
  if (foto != null && pr) { await sleep(400); await doPhoto(AG.photoPrompt(foto || pr.what, pr.him !== false), pr.him !== false); }
  const lu = parts[parts.length - 1] || ""; const ph = AG.physical(lu); if (ph && Math.random() < .5) burst(ph, 4);
  if (S.sinceMem >= 4) extractMemories(); armIdle();
}
const c2cap = (mood) => { const l = ((LS.get("profile", {}).largo) || "medio"); return l === "corto" ? .8 : l === "largo" ? 1.25 : 1; };
async function regenerate() {
  if (S.busy) return; let n = 0; while (S.items.length && S.items[S.items.length - 1].role === "assistant") { removeItem(S.items[S.items.length - 1]); n++; }
  const lu = [...S.items].reverse().find((x) => x.role === "user"); if (!lu) { toast("No hay nada que repetir"); return; }
  await respond({ text: lu.text, hidden: null, note: "\n(Ella quiere otra versión de tu respuesta anterior: contesta distinto.)", research: null });
}
function armIdle() { clearTimeout(S.idleT); if (!cfg().first || S.idleSent) return; S.idleT = setTimeout(async () => { if (S.busy || document.hidden || S.idleSent) return; S.idleSent = true; await respond({ text: "", hidden: "(" + AG.idleHint() + ")", research: null }); }, 4 * 60 * 1000); }
document.addEventListener("visibilitychange", () => { if (!document.hidden) greetIfAway(); });
async function greetIfAway() {
  if (S.busy || !cfg().first || $("app").classList.contains("hidden")) return; const last = [...S.items].reverse().find((x) => x.role !== "system"); if (!last) return;
  const away = Date.now() - last.t; if (away > 3 * 3600 * 1000 && last.role !== "assistant" || away > 6 * 3600 * 1000) await respond({ text: "", hidden: "(" + AG.greetingHint(away, cfg().nombre) + ")", research: null });
}

/* ---------- menús ---------- */
function openMenu() { const m = $("menu"); m.replaceChildren(); const items = [["🎭 Ánimo de AlfredoG", moodSheet], ["🎮 Jugar algo", gamesSheet], ["🎲 Sorpréndeme", surprise], ["💛 Recuerdos", memSheet], ["🔍 Buscar en el chat", searchSheet], ["🌈 Color del chat", themeSheet], ["⚙️ Ajustes", settingsSheet], ["🗑 Borrar chat", clearChat], ["📤 Exportar conversación", exportSheet], ["📥 Importar conversación", () => $("import-file").click()], ["ℹ️ Sobre AlfredoG", aboutSheet]];
  items.forEach(([t, f]) => m.append(el("button", { text: t, onclick: () => { m.classList.add("hidden"); f(); } }))); m.classList.toggle("hidden"); }
function moodSheet() { const c = cfg(); openSheet("🎭 Ánimo de AlfredoG", AG.MOOD_IDS.map((id) => { const m = AG.MOODS[id]; return el("button", { class: "list-item", onclick: () => { const cc = cfg(); cc.mood = id; AG.saveCfg(cc); closeSheet(); refreshStatus(); toast("Ánimo: " + m.label + " " + m.e); } }, el("span", { text: m.e, style: "font-size:24px" }), el("span", { class: "grow", text: m.label + (c.mood === id ? "  ✓" : "") })); })); }
function gamesSheet() { openSheet("🎮 Jugar algo", [S.game ? el("button", { class: "list-item", text: "⏹ Terminar el juego", onclick: () => { S.game = null; closeSheet(); refreshStatus(); toast("Juego terminado"); } }) : null].concat(AG.GAMES.map((g) => el("button", { class: "list-item", onclick: () => { closeSheet(); S.game = g; S.gameN = 0; refreshStatus(); send(g[3]); } }, el("span", { text: g[2], style: "font-size:24px" }), el("span", { class: "grow", text: g[1] }))))); }
function surprise() { const c = cfg(), sp = AG.spec(curMood()); const h = c.adult && Math.random() < .6 ? "(Ella te pidió que la sorprendas. Propón tú este escenario o rol en tu estilo, corto y sin cortar la vibra: \"" + AG.pickScenario() + "\")" : "(Ella te pidió que la sorprendas. Hazlo con " + sp.surprise + ". Corto y natural, sin preguntar si quiere.)"; send("", { hidden: h }); }
function themeSheet() { const th = [["ambar", "🟠 Ámbar (AlfredoG)"], ["noche", "🔵 Noche"], ["bosque", "🟢 Bosque"], ["vino", "🔴 Vino"], ["gris", "⚫ Gris"]]; openSheet("🌈 Color del chat", th.map(([id, t]) => el("button", { class: "list-item", text: t + (cfg().theme === id ? "  ✓" : ""), onclick: () => { const c = cfg(); c.theme = id; AG.saveCfg(c); applyTheme(); closeSheet(); } }))); }
function clearChat() { ask("🗑 Borrar chat", "¿Borrar toda la conversación con AlfredoG? (los recuerdos se quedan)", [{ t: "Borrar", cls: "danger", f: async () => { S.items = []; S.game = null; saveChat(); try { await AG.IDB.clear("img"); } catch (e) { } urls.clear(); renderAll(); toast("Conversación reiniciada"); setTimeout(() => firstGreeting(), 400); } }, { t: "Cancelar", cls: "ghost" }]); }
function aboutSheet() { openSheet("ℹ️ Sobre AlfredoG", [el("img", { class: "big-av", src: "img/avatar.jpg", alt: "AlfredoG" }), el("p", { text: "AlfredoG tiene 24 años y es un personaje de IA que hace Alfredo para platicar contigo. No es una persona real. Solo texto: no manda fotos explícitas ni desnudos. Es para mayores de 18." }), el("p", { class: "tiny", text: "Tu chat, tus recuerdos y tus llaves se quedan solo en este navegador. Nada se manda a un servidor propio: la página llama directo a Groq/Gemini con tus llaves." })]); }
$("av-btn").onclick = aboutSheet; $("who-btn").onclick = moodSheet;
function searchSheet() {
  const inp = el("input", { class: "f", placeholder: "Buscar en la conversación…", type: "search" }), res = el("div"); openSheet("🔍 Buscar", [inp, res]); inp.focus();
  inp.oninput = () => { res.replaceChildren(); const q = norm(inp.value.trim()); if (q.length < 2) return; const hits = S.items.filter((i) => i.text && norm(i.text).includes(q)).slice(-40).reverse(); if (!hits.length) res.append(el("p", { class: "tiny", text: "Nada." })); hits.forEach((i) => res.append(el("button", { class: "list-item", onclick: () => { closeSheet(); const n = $("list").querySelector('[data-id="' + i.id + '"]'); if (n) { n.scrollIntoView({ block: "center" }); n.firstChild.style.outline = "2px solid var(--acc)"; setTimeout(() => (n.firstChild.style.outline = ""), 2200); } } }, el("span", { class: "grow", text: (i.role === "user" ? "Tú" : "AlfredoG") + " · " + (i.text.length > 90 ? i.text.slice(0, 90) + "…" : i.text) })))); };
}
function memSheet() {
  const draw = () => {
    const body = []; const l = limits(), m = mems(), a = autoMems(), inp = el("input", { class: "f", placeholder: "Escribe algo que quieras que recuerde…" });
    body.push(el("p", { class: "tiny", text: "También puedes escribirle en el chat: “AlfredoG, recuerda que …”." }), inp, el("button", { class: "btn small", text: "➕ Guardar recuerdo", onclick: () => { if (inp.value.trim().length < 3) return; addMem(inp.value); toast("Guardado 💛"); draw(); } }));
    body.push(el("div", { class: "sec", text: "💛 Lo que me pediste recordar (" + m.length + ")" })); if (!m.length) body.push(el("p", { class: "tiny", text: "Nada todavía." })); m.forEach((x) => body.push(el("div", { class: "list-item" }, el("span", { class: "grow", text: x.c }), el("button", { class: "btn ghost small", text: "🗑", onclick: () => { LS.set("mem", mems().filter((y) => y.id !== x.id)); draw(); } }))));
    body.push(el("div", { class: "sec", text: "🧠 Lo que he ido aprendiendo de ti (" + a.length + ")" })); if (!a.length) body.push(el("p", { class: "tiny", text: "Se llena solito mientras platicamos." })); a.forEach((x, i) => body.push(el("div", { class: "list-item" }, el("span", { class: "grow", text: x.m }), el("button", { class: "btn ghost small", text: "🗑", onclick: () => { const z = autoMems(); z.splice(i, 1); LS.set("automem", z); draw(); } }))));
    const chips = (k, title) => { body.push(el("div", { class: "sec", text: title })); const w = el("div", { class: "chips" }); if (!l[k].length) w.append(el("span", { class: "tiny", text: "(vacío)" })); l[k].forEach((x, i) => w.append(el("span", { class: "chip" }, x, el("button", { text: "✕", onclick: () => { const z = limits(); z[k].splice(i, 1); LS.set("limits", z); draw(); } })))); body.push(w); };
    chips("likes", "😍 Le encanta"); chips("no", "🚫 No le gusta (lo respeto siempre)");
    body.push(el("div", { class: "sec" }), el("button", { class: "btn danger small", text: "🗑 Borrar todos los recuerdos", onclick: () => { LS.set("mem", []); LS.set("automem", []); LS.set("limits", { no: [], likes: [] }); draw(); } }));
    openSheet("💛 Recuerdos", body);
  }; draw();
}

/* ---------- exportar / importar ---------- */
function download(name, mime, data) { const blob = data instanceof Blob ? data : new Blob([data], { type: mime }); const a = el("a", { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); }
function exportTxt() { const c = cfg(); return S.items.filter((i) => i.role !== "system").map((i) => "[" + new Date(i.t).toLocaleString("es-MX") + "] " + (i.role === "user" ? c.nombre : "AlfredoG") + ": " + (i.img && !i.text ? "(foto)" : i.text)).join("\n"); }
async function exportJson() { const items = []; for (const i of S.items) { const o = Object.assign({}, i); delete o.pending; if (i.img) o.imgData = await imgURL(i.img); items.push(o); } return JSON.stringify({ app: "alfredog", v: 1, exported: new Date().toISOString(), chat: items, mem: mems(), automem: autoMems(), limits: limits(), profile: LS.get("profile", {}) }); }
function exportSheet() { openSheet("📤 Exportar conversación", [
  el("button", { class: "list-item", text: "📄 Texto (.txt) para leer o mandar", onclick: () => { closeSheet(); exportChoose("txt"); } }),
  el("button", { class: "list-item", text: "🗂 Respaldo (.json) con fotos adentro", onclick: () => { closeSheet(); exportChoose("json"); } })]); }
function exportChoose(kind) { openSheet("📤 Exportar ." + kind, [
  el("button", { class: "list-item", text: "💾 Guardar en el cel", onclick: async () => { closeSheet(); const d = kind === "json" ? await exportJson() : exportTxt(); download("alfredog-" + new Date().toISOString().slice(0, 10) + "." + kind, kind === "json" ? "application/json" : "text/plain", d); toast("Guardado en descargas"); } }),
  el("button", { class: "list-item", text: "📤 Compartir (WhatsApp, Drive…)", onclick: async () => { closeSheet(); const d = kind === "json" ? await exportJson() : exportTxt(); try { const f = new File([d], "alfredog." + kind, { type: kind === "json" ? "application/json" : "text/plain" }); if (navigator.canShare && navigator.canShare({ files: [f] })) await navigator.share({ files: [f] }); else if (navigator.share && kind === "txt") await navigator.share({ text: d }); else { download("alfredog." + kind, "text/plain", d); toast("Tu navegador no comparte; lo guardé"); } } catch (e) { } } })]); }
$("import-file").onchange = async (e) => {
  const f = e.target.files[0]; e.target.value = ""; if (!f) return; const txt = await f.text(); let items = [], extra = null;
  try { if (/\.json$/i.test(f.name) || txt.trim().startsWith("{")) { const j = JSON.parse(txt); if (j.app !== "alfredog") throw new Error("Ese archivo no es de AlfredoG"); extra = j; items = j.chat || []; }
    else { const c = cfg(); items = txt.split("\n").map((l) => /^\[([^\]]*)\]\s*([^:]{1,30}):\s*([\s\S]*)$/.exec(l)).filter(Boolean).map((m) => ({ id: uid(), role: m[2].trim() === "AlfredoG" ? "assistant" : "user", text: m[3], t: Date.parse(m[1]) || Date.now() })); } } catch (er) { return toast("No pude leer: " + er.message, 4000); }
  if (!items.length) return toast("No encontré mensajes en ese archivo", 4000);
  ask("📥 Importar", "Encontré " + items.length + " mensajes. ¿Reemplazo el chat actual o los agrego?", [{ t: "Reemplazar", cls: "danger", f: () => doImport(items, extra, true) }, { t: "Agregar", f: () => doImport(items, extra, false) }, { t: "Cancelar", cls: "ghost" }]);
};
async function doImport(items, extra, replace) {
  if (replace) { S.items = []; try { await AG.IDB.clear("img"); } catch (e) { } urls.clear(); }
  for (const i of items) { const it = { id: uid(), role: i.role, text: i.text || "", via: i.via || null, t: i.t || Date.now(), reac: i.reac, src: i.src }; if (i.imgData) { const k = "i" + uid(); await AG.IDB.put("img", k, i.imgData); it.img = k; } S.items.push(it); }
  S.items.sort((a, b) => a.t - b.t); if (extra) { if (extra.mem && replace) LS.set("mem", extra.mem); else if (extra.mem) LS.set("mem", mems().concat(extra.mem.filter((x) => !mems().some((y) => y.c === x.c)))); if (extra.automem) LS.set("automem", replace ? extra.automem : autoMems().concat(extra.automem.filter((x) => !autoMems().some((y) => y.m === x.m)))); if (extra.limits && replace) LS.set("limits", extra.limits); if (extra.profile && replace) LS.set("profile", extra.profile); }
  saveChat(); renderAll(); toast("Importados " + items.length + " mensajes 📥");
}

/* ---------- ajustes ---------- */
function settingsSheet() {
  const c = cfg(), keys = AG.keys(); const body = []; const inputs = {};
  body.push(el("div", { class: "sec", text: "👤 Tú" }), (inputs.nombre = el("input", { class: "f", value: c.nombre, placeholder: "Tu nombre", maxlength: 24 })));
  const kd = el("details", { open: !AG.hasAnyKey() }, el("summary", { text: "🔑 Llaves gratis (se guardan solo en este navegador)" }));
  kd.append(el("p", { class: "tiny", text: "Groq va primero. Si una llave se pasa de cuota, rota a la siguiente. Nunca van dentro de la página." }));
  const res = {};
  for (const p of AG.PROVS) {
    const [id, name, , max, link, ex] = p; const box = el("div"); box.append(el("div", { class: "sec", text: (id === "groq" ? "⚡ " : id === "gemini" ? "✨ " : "➕ ") + name + (id === "groq" ? " (va primero)" : id === "gemini" ? " (respaldo y voz)" : " (opcional)") }), el("a", { href: link, target: "_blank", rel: "noopener", class: "tiny", text: "Sacar llave gratis ↗" }));
    inputs[id] = []; for (let i = 0; i < max; i++) { const inp = el("input", { class: "f", type: "password", placeholder: "Llave " + (i + 1) + (ex ? "  (" + ex + ")" : ""), value: keys[id][i] || "", autocomplete: "off", autocapitalize: "off", spellcheck: "false" }); const r = el("span", { class: "res" }); res[id + i] = r; box.append(el("div", { class: "keyrow" }, inp, r)); inputs[id].push(inp); }
    (id === "groq" || id === "gemini" ? kd : kd).append(box);
  }
  kd.append(el("label", { class: "chk" }, (inputs.polli = el("input", { type: "checkbox" })), el("span", { text: "🆓 Si no hay llaves o todas fallan, probar Pollinations (sin llave; hoy suele fallar, mejor pon llaves)" }))); inputs.polli.checked = c.polli_text;
  kd.append(el("button", { class: "btn ghost", text: "🧪 Probar mis llaves", onclick: async () => { for (const p of AG.PROVS) for (let i = 0; i < inputs[p[0]].length; i++) { const k = inputs[p[0]][i].value.trim(); const r = res[p[0] + i]; if (!k) { r.textContent = ""; continue; } r.textContent = "…"; r.textContent = await AG.testKey(p[0], k); } } }));
  body.push(kd);
  const vd = el("details", {}, el("summary", { text: "🔊 Voz de AlfredoG (Gemini)" }));
  vd.append(el("p", { class: "tiny", text: "Cada mensaje trae un 🔊. Usa la voz que Gemini diseña para AlfredoG con tu llave de Gemini (plan gratis: ~10 voces al día por modelo). Si no hay llave, usa la voz de tu navegador." }), (inputs.voz_key = el("input", { class: "f", type: "password", placeholder: "Llave de Gemini solo para la voz (opcional, si no usa la de arriba)", value: c.voz_key, autocomplete: "off" })),
    el("label", { class: "chk" }, (inputs.voz_auto = el("input", { type: "checkbox" })), el("span", { text: "Leer en voz alta las respuestas de AlfredoG (apagado por defecto)" })),
    el("label", { class: "chk" }, (inputs.voz_browser = el("input", { type: "checkbox" })), el("span", { text: "Si falla Gemini, usar la voz del navegador" })),
    el("label", { class: "chk" }, (inputs.mic_send = el("input", { type: "checkbox" })), el("span", { text: "🎤 Mandar solo el mensaje cuando termine de hablarle" })),
    el("button", { class: "btn ghost", text: "▶️ Probar la voz", onclick: async () => { saveFromInputs(true); await speak({ id: "test", text: "Qué onda " + cfg().nombre + ", soy AlfredoG. Ya me escuchas, ¿cómo vas?" }); } })); inputs.voz_auto.checked = c.voz_auto; inputs.voz_browser.checked = c.voz_browser; inputs.mic_send.checked = c.mic_send; body.push(vd);
  const pd = el("details", {}, el("summary", { text: "😈 Personalidad" }));
  pd.append(el("label", { class: "chk" }, (inputs.adult = el("input", { type: "checkbox" })), el("span", { text: "🔥 Modo +18 (plática picante entre adultos, solo texto; nunca imágenes sexuales)" })),
    el("label", { class: "chk" }, (inputs.intense = el("input", { type: "checkbox" })), el("span", { text: "🌶 Modo intenso (dentro del +18: más directo y toma la iniciativa)" })),
    el("div", { class: "tiny", id: "int-l", text: "Intensidad +18: " + c.intensity + "/10" }), (inputs.intensity = el("input", { type: "range", min: 1, max: 10, value: c.intensity, style: "width:100%", oninput: (e) => ($("int-l").textContent = "Intensidad +18: " + e.target.value + "/10") })),
    el("div", { class: "sec", text: "🎭 Ánimo" }), (inputs.mood = el("select", { class: "f" }, AG.MOOD_IDS.map((id) => el("option", { value: id, text: AG.MOODS[id].e + " " + AG.MOODS[id].label })))),
    el("div", { class: "sec", text: "✍️ Extra de personalidad (opcional)" }), (inputs.persona_extra = el("textarea", { class: "f", rows: 3, placeholder: "ej. le gusta el rap, me dice 'mi reina', odia el reguetón", maxlength: 600 })),
    el("label", { class: "chk" }, (inputs.first = el("input", { type: "checkbox" })), el("span", { text: "💬 AlfredoG me escribe solo (saludo al regresar y si me quedo callada 4 min)" }))); inputs.adult.checked = c.adult; inputs.intense.checked = c.intense; inputs.mood.value = c.mood; inputs.persona_extra.value = c.persona_extra; inputs.first.checked = c.first; body.push(pd);
  const fd = el("details", {}, el("summary", { text: "📸 Fotos por chat" }));
  fd.append(el("p", { class: "tiny", text: "Pídele: “mándame una foto tuya”, “hazme una imagen de un atardecer”. Solo fotos normales y vestidas." }), el("div", { class: "sec", text: "Motor de fotos" }),
    (inputs.photo_engine = el("select", { class: "f" }, el("option", { value: "auto", text: "Automático (Gemini si hay llave y cuota; si no AI Horde gratis; luego Pollinations)" }), el("option", { value: "horde", text: "AI Horde (gratis, sin llave, tarda 1-4 min)" }), el("option", { value: "gemini", text: "Gemini (con tu llave; usa la foto de AlfredoG de referencia)" }), el("option", { value: "polli", text: "Pollinations (sin llave; hoy suele fallar)" }), el("option", { value: "link", text: "Mi enlace propio (https://…)" }))),
    (inputs.img_url = el("input", { class: "f", placeholder: "Enlace de imágenes (https://…)", value: c.img_url })), (inputs.img_token = el("input", { class: "f", type: "password", placeholder: "Clave del enlace (opcional)", value: c.img_token }))); inputs.photo_engine.value = c.photo_engine; body.push(fd);
  const save = el("button", { class: "btn big", text: "💾 Guardar", onclick: () => { saveFromInputs(); closeSheet(); toast("Guardado ✅"); } });
  body.push(el("div", { class: "sec" }), save, el("button", { class: "btn ghost", text: "🗑 Reiniciar conversación", onclick: () => { saveFromInputs(); closeSheet(); clearChat(); } }));
  function saveFromInputs(quiet) {
    const n = Object.assign(cfg(), { nombre: inputs.nombre.value.trim() || "Cielo", polli_text: inputs.polli.checked, voz_key: inputs.voz_key.value.trim(), voz_auto: inputs.voz_auto.checked, voz_browser: inputs.voz_browser.checked, mic_send: inputs.mic_send.checked, adult: inputs.adult.checked && !!LS.get("age18", false), intense: inputs.intense.checked, intensity: +inputs.intensity.value, mood: inputs.mood.value, persona_extra: inputs.persona_extra.value, first: inputs.first.checked, photo_engine: inputs.photo_engine.value, img_url: inputs.img_url.value.trim(), img_token: inputs.img_token.value.trim() });
    AG.saveCfg(n); const k = {}; for (const p of AG.PROVS) k[p[0]] = inputs[p[0]].map((i) => i.value.trim()).filter(Boolean); AG.saveKeys(k); refreshStatus(); applyTheme();
  }
  inputs.adult.addEventListener("change", () => { if (inputs.adult.checked && !c.adult) { inputs.adult.checked = confirm("Confirmo que soy mayor de 18 años y quiero plática picante en texto con AlfredoG (un personaje de IA adulto). Nada de imágenes sexuales y nada con menores."); } });
  openSheet("⚙️ Ajustes", body);
}
$("menu-btn").onclick = (e) => { e.stopPropagation(); openMenu(); }; document.addEventListener("click", (e) => { if (!$("menu").contains(e.target)) $("menu").classList.add("hidden"); });
$("sheet-x").onclick = closeSheet; $("sheet").addEventListener("click", (e) => { if (e.target === $("sheet")) closeSheet(); });
$("viewer-x").onclick = () => $("viewer").classList.add("hidden"); $("viewer").addEventListener("click", (e) => { if (e.target === $("viewer")) $("viewer").classList.add("hidden"); });

/* ---------- entrada ---------- */
function autoGrow() { const i = $("input"); i.style.height = "auto"; i.style.height = Math.min(140, i.scrollHeight) + "px"; }
$("input").addEventListener("input", autoGrow); $("input").addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); sendTyped(); } });
$("send").onclick = sendTyped;

/* ---------- primer uso ---------- */
function firstGreeting() {
  const n = cfg().nombre; const a = addItem("assistant", "qué onda " + n + " 😏 soy AlfredoG, un personaje de IA que armó Alfredo pa platicar contigo. aquí ando pa lo que se ofrezca, el desmadre o lo serio.", "bienvenida");
  setTimeout(() => addItem("assistant", "cuéntame, cómo va tu día?", "bienvenida"), 900);
}
function onboarding(done) {
  const body = $("onb-body"); const st = { nombre: cfg().nombre }; $("onb").classList.remove("hidden");
  const step1 = () => { body.replaceChildren(el("h2", { text: "1 de 2 · ¿Cómo te digo?" }), el("p", { text: "Soy AlfredoG, un personaje de IA (24 años). Aquí platicamos tú y yo por texto." }), (st.inp = el("input", { class: "f", value: st.nombre, maxlength: 24, placeholder: "Tu nombre" })), el("button", { class: "btn big", text: "Seguir →", onclick: () => { st.nombre = st.inp.value.trim() || "Cielo"; const c = cfg(); c.nombre = st.nombre; AG.saveCfg(c); step2(); } })); };
  const step2 = () => {
    const key = el("input", { class: "f", type: "password", placeholder: "Pega aquí tu llave de Groq (gsk_…)", autocomplete: "off", autocapitalize: "off", spellcheck: "false" }); const out = el("div", { class: "tiny" });
    body.replaceChildren(el("h2", { text: "2 de 2 · Mi cerebro gratis" }), el("p", { text: "Para contestarte uso Groq, que es gratis. Necesitas una llave (como una contraseña tuya). Se saca en 1 minuto:" }),
      el("ol", { class: "steps" }, el("li", {}, "Toca ", el("a", { href: "https://console.groq.com/keys", target: "_blank", rel: "noopener", text: "console.groq.com/keys ↗" }), " (se abre otra pestaña)."), el("li", { text: "Entra con tu cuenta de Google (o crea una, es gratis)." }), el("li", { text: "Toca “Create API Key”, ponle de nombre “AlfredoG” y toca “Submit”." }), el("li", { text: "Copia la llave que empieza con gsk_ (botón “Copy”)." }), el("li", { text: "Regresa aquí, pégala abajo y toca “Probar y entrar”." })),
      key, out, el("button", { class: "btn big", text: "Probar y entrar ✅", onclick: async () => { const k = key.value.trim(); if (!k) { out.textContent = "Pega tu llave primero, o toca “Entrar sin llave”."; return; } out.textContent = "Probando…"; const r = await AG.testKey("groq", k); out.textContent = r; if (r.startsWith("✅") || r.startsWith("⚠️")) { const ks = AG.keys(); ks.groq = [k]; AG.saveKeys(ks); setTimeout(finish, 700); } } }),
      el("button", { class: "btn ghost", text: "Entrar sin llave (más lento)", onclick: finish }), el("p", { class: "tiny", text: "Tu llave se guarda solo en este navegador. Luego puedes poner más (hasta 3 de Groq y 3 de Gemini) en ⋮ → Ajustes." }));
  };
  const finish = () => { LS.set("onb", true); $("onb").classList.add("hidden"); done(); };
  step1();
}

/* ---------- arranque ---------- */
function start() {
  applyTheme(); $("app").classList.remove("hidden"); S.items = LS.get("chat", []); renderAll(); refreshStatus(); setupMic(); autoGrow();
  if (!S.items.length) firstGreeting(); else setTimeout(greetIfAway, 800); armIdle();
}
function boot() {
  applyTheme();
  if (!LS.get("age18", false)) { $("gate").classList.remove("hidden"); $("gate-yes").onclick = () => { LS.set("age18", true); $("gate").classList.add("hidden"); boot2(); }; $("gate-no").onclick = () => { $("gate").querySelector(".card").innerHTML = "<h2>Hasta luego 👋</h2><p>Este chat es solo para mayores de 18 años.</p>"; }; }
  else boot2();
}
function boot2() { if (!LS.get("onb", false)) onboarding(start); else start(); }
if ("speechSynthesis" in window) speechSynthesis.getVoices();
boot();
})();
