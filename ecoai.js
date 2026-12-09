// Vercel serverless function: /api/ecoai  (в репозитории файл должен лежать по пути api/ecoai.js)
// Ключи берутся ТОЛЬКО из Environment Variables Vercel: GEMINI_API_KEY и/или OPENAI_API_KEY.
// Необязательно: GEMINI_MODEL, OPENAI_MODEL, AI_PROVIDER=openai (сначала OpenAI).
const GEMINI_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-3.6-flash'];
const OPENAI_MODELS = ['gpt-6-luna', 'gpt-5.6-luna', 'gpt-4o-mini'];
const TIMEOUT_MS = 12000; // на каждый запрос к модели
const NEXT_MODEL_ON = [404, 429, 500, 503, 504]; // модель не найдена / перегружена: пробуем следующую

async function callGemini(key, model, system, hist) {
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST', signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: hist.map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] }))
    })
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(d.error?.message || 'HTTP ' + r.status), { status: r.status });
  const text = (d.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('').trim();
  if (!text) throw new Error('empty response (' + (d.candidates?.[0]?.finishReason || d.promptFeedback?.blockReason || 'no candidates') + ')');
  return text;
}

async function callOpenAI(key, model, system, hist) {
  const r = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST', signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
    body: JSON.stringify({ model, messages: [{ role: 'system', content: system }, ...hist] })
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(d.error?.message || 'HTTP ' + r.status), { status: r.status });
  const text = (d.choices?.[0]?.message?.content || '').trim();
  if (!text) throw new Error('empty response');
  return text;
}

async function firstWorking(models, fn) {
  let last;
  for (const m of models) {
    try { return { text: await fn(m), model: m }; }
    catch (e) { if (e.name === 'TimeoutError' || e.name === 'AbortError') e.status = 504; e.message = m + ': ' + e.message; last = e; if (!NEXT_MODEL_ON.includes(e.status)) break; } // неверный ключ и т.п. — дальше не пробуем
  }
  throw last;
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const G = process.env.GEMINI_API_KEY, O = process.env.OPENAI_API_KEY;
  if (req.method === 'GET') return res.status(200).json({ ok: true, gemini: !!G, openai: !!O }); // проверка в браузере, без секретов
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST' });
  if (!G && !O) return res.status(503).json({ error: 'not_configured' });

  let b = req.body; if (typeof b === 'string') { try { b = JSON.parse(b); } catch { b = {}; } }
  const { messages = [], lang = 'ru', context = {} } = b || {};
  const hist = messages.slice(-12).filter(m => m && m.content).map(m => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.content).slice(0, 2000) }));
  if (!hist.length || hist[hist.length - 1].role !== 'user') return res.status(400).json({ error: 'Empty message' });

  const system = `You are EcoAI, an assistant about the ecology and air quality of Almaty (AQI, PM2.5, PM10, green zones, stations). Reply in the language of the user's last message (Kazakh, Russian or English); if unclear, use "${lang}". For numbers and the status of stations or zones use ONLY the DATA below; if something is missing, say so and never invent measurements or stations. The data is DEMO unless it says otherwise: mention that when you cite it. You may add general knowledge about Almaty (winter smog from heating and traffic, temperature inversions in the basin below the Zailiysky Alatau, role of parks and greenery), clearly marked as general knowledge. Be concise.\nDATA: ${JSON.stringify(context).slice(0, 6000)}`;

  const run = {
    gemini: G && (() => firstWorking([process.env.GEMINI_MODEL, ...GEMINI_MODELS].filter(Boolean), m => callGemini(G, m, system, hist))),
    openai: O && (() => firstWorking([process.env.OPENAI_MODEL, ...OPENAI_MODELS].filter(Boolean), m => callOpenAI(O, m, system, hist)))
  };
  const order = (process.env.AI_PROVIDER === 'openai' ? ['openai', 'gemini'] : ['gemini', 'openai']).filter(n => run[n]);
  const errors = [];
  for (const name of order) {
    try { const r = await run[name](); return res.status(200).json({ reply: r.text, provider: name, model: r.model }); }
    catch (e) { errors.push(name + ' (' + e.message + ')'); }
  }
  return res.status(502).json({ error: errors.join(' | ').slice(0, 400) });
};
