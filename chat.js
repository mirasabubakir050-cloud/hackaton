// POST /api/chat — адаптеры провайдеров. GET /api/chat — какие провайдеры настроены.
const DEF = {
  gemini: 'gemini-2.5-flash', openai: 'gpt-4o-mini', anthropic: 'claude-sonnet-4-5',
  groq: 'llama-3.3-70b-versatile', openrouter: 'openai/gpt-4o-mini'
};
const KEY = { gemini: 'GEMINI_API_KEY', openai: 'OPENAI_API_KEY', anthropic: 'ANTHROPIC_API_KEY', groq: 'GROQ_API_KEY', openrouter: 'OPENROUTER_API_KEY' };
const OA = { openai: 'https://api.openai.com/v1/chat/completions', groq: 'https://api.groq.com/openai/v1/chat/completions', openrouter: 'https://openrouter.ai/api/v1/chat/completions' };
const LN = { ru: 'русском', kz: 'казахском', en: 'English' };

const adapters = {
  async openaiLike(p, key, model, system, msgs) {
    const r = await fetch(OA[p], { method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
      body: JSON.stringify({ model, messages: [{ role: 'system', content: system }, ...msgs] }) });
    const j = await r.json(); if (!r.ok) throw new Error(j.error?.message || r.status);
    return j.choices?.[0]?.message?.content || '';
  },
  async anthropic(p, key, model, system, msgs) {
    const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model, max_tokens: 1000, system, messages: msgs }) });
    const j = await r.json(); if (!r.ok) throw new Error(j.error?.message || r.status);
    return (j.content || []).filter(b => b.type === 'text').map(b => b.text).join('\n');
  },
  async gemini(p, key, model, system, msgs) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, { method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] },
        contents: msgs.map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })) }) });
    const j = await r.json(); if (!r.ok) throw new Error(j.error?.message || r.status);
    return (j.candidates?.[0]?.content?.parts || []).map(x => x.text || '').join('');
  }
};

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'GET') {
    const out = {}; for (const p in KEY) out[p] = { enabled: !!process.env[KEY[p]], model: process.env[p.toUpperCase() + '_MODEL'] || DEF[p] };
    return res.status(200).json({ providers: out });
  }
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  try {
    const { provider, model, lang = 'ru', messages = [], context = '' } = req.body || {};
    if (!KEY[provider]) return res.status(400).json({ error: 'Unknown provider' });
    const key = process.env[KEY[provider]];
    if (!key) return res.status(503).json({ error: 'not_configured' });
    const msgs = messages.slice(-12).map(m => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.content).slice(0, 4000) }));
    if (!msgs.length || msgs[0].role !== 'user') return res.status(400).json({ error: 'Bad messages' });
    const system = `You are EcoAI, an environmental assistant for Almaty, Kazakhstan. Answer in ${LN[lang] || 'English'}. Explain AQI, PM2.5, PM10, green zones and ways to improve ecology. Use ONLY the data below for current numbers; if data is missing, say so, never invent measurements.\n\nCURRENT DATA:\n${String(context).slice(0, 3000)}`;
    const mdl = String(model || process.env[provider.toUpperCase() + '_MODEL'] || DEF[provider]).slice(0, 100);
    const fn = provider === 'anthropic' ? adapters.anthropic : provider === 'gemini' ? adapters.gemini : adapters.openaiLike;
    const text = await fn(provider, key, mdl, system, msgs);
    res.status(200).json({ text });
  } catch (e) { res.status(502).json({ error: String(e.message || e).slice(0, 300) }); }
};
