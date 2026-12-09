// Vercel serverless function: POST /api/ecoai
// Keys come ONLY from environment variables: GEMINI_API_KEY and/or OPENAI_API_KEY
// Optional: AI_PROVIDER=openai, GEMINI_MODEL, OPENAI_MODEL
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  const { messages = [], lang = 'ru', context = {} } = req.body || {};
  const G = process.env.GEMINI_API_KEY, O = process.env.OPENAI_API_KEY;
  if (!G && !O) return res.status(503).json({ error: 'not_configured' });
  const system = `You are EcoAI, an assistant about Almaty ecology and air quality (AQI, PM2.5, PM10, green zones). Reply in the user's language (Kazakh, Russian or English; default "${lang}"). Use ONLY the data below. If data is missing, say so; never invent measurements or stations. The data is DEMO unless it says otherwise, so mention that when you cite it.\nDATA: ${JSON.stringify(context).slice(0, 6000)}`;
  const hist = messages.slice(-12).map(m => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.content).slice(0, 2000) }));
  const useOpenAI = (process.env.AI_PROVIDER === 'openai' && O) || !G;
  try {
    let reply, r, d;
    if (useOpenAI) {
      r = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + O },
        body: JSON.stringify({ model: process.env.OPENAI_MODEL || 'gpt-4o-mini', messages: [{ role: 'system', content: system }, ...hist] })
      });
      d = await r.json();
      if (!r.ok) throw new Error(d.error?.message || 'OpenAI HTTP ' + r.status);
      reply = d.choices?.[0]?.message?.content;
    } else {
      r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${process.env.GEMINI_MODEL || 'gemini-2.5-flash'}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': G },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: hist.map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] }))
        })
      });
      d = await r.json();
      if (!r.ok) throw new Error(d.error?.message || 'Gemini HTTP ' + r.status);
      reply = d.candidates?.[0]?.content?.parts?.map(p => p.text).join('');
    }
    if (!reply) throw new Error('Empty response from the AI provider');
    return res.status(200).json({ reply, provider: useOpenAI ? 'openai' : 'gemini' });
  } catch (e) {
    return res.status(502).json({ error: String(e.message || e).slice(0, 300) });
  }
};
