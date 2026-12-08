// GET /api/stations — реальные станции OpenAQ (нужен OPENAQ_API_KEY). Без ключа честно отвечает 503.
module.exports = async (req, res) => {
  const key = process.env.OPENAQ_API_KEY;
  if (!key) return res.status(503).json({ error: 'not_configured', stations: [] });
  const H = { 'X-API-Key': key };
  try {
    const l = await (await fetch('https://api.openaq.org/v3/locations?coordinates=43.238,76.945&radius=25000&limit=30', { headers: H })).json();
    const locs = l.results || [];
    const stations = await Promise.all(locs.map(async loc => {
      try {
        const names = {}; (loc.sensors || []).forEach(s => names[s.id] = s.parameter?.name);
        const lt = await (await fetch(`https://api.openaq.org/v3/locations/${loc.id}/latest`, { headers: H })).json();
        const values = {}; let time = null;
        (lt.results || []).forEach(r => { const n = names[r.sensorsId]; if (n) values[n] = r.value; time = r.datetime?.utc || time; });
        return { name: loc.name, lat: loc.coordinates?.latitude, lon: loc.coordinates?.longitude, values, time };
      } catch { return null; }
    }));
    res.setHeader('Cache-Control', 's-maxage=600, stale-while-revalidate=300');
    res.status(200).json({ stations: stations.filter(s => s && s.lat != null) });
  } catch (e) { res.status(502).json({ error: String(e.message || e), stations: [] }); }
};
