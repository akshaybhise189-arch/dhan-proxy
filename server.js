const express = require('express');
const cors    = require('cors');

const app = express();
app.use(cors());
app.use(express.json());

// Cache for NSE instrument list
let nseInstrumentCache = null;
let cacheTime = null;
const CACHE_HOURS = 12; // refresh every 12 hours

app.get('/', (req, res) => {
  res.json({ status: 'Dhan Multi-Scanner Proxy running!', version: '2.0' });
});

// ── LTP endpoint (F&O + Equity) ──
app.post('/api/ltp', async (req, res) => {
  const clientId    = req.headers['client-id'];
  const accessToken = req.headers['access-token'];
  if (!clientId || !accessToken)
    return res.status(400).json({ error: 'client-id and access-token headers required' });

  try {
    const response = await fetch('https://api.dhan.co/v2/marketfeed/ltp', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'access-token': accessToken,
        'client-id':    clientId,
      },
      body: JSON.stringify(req.body),
    });
    const data = await response.json();
    res.status(response.status).json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── NSE Instrument List endpoint ──
// Fetches all NSE_EQ instruments from Dhan and returns simplified list
app.get('/api/instruments/nse', async (req, res) => {
  const accessToken = req.headers['access-token'];
  const clientId    = req.headers['client-id'];

  // Return cache if fresh
  if (nseInstrumentCache && cacheTime &&
      (Date.now() - cacheTime) < CACHE_HOURS * 3600 * 1000) {
    return res.json({ source: 'cache', count: nseInstrumentCache.length, data: nseInstrumentCache });
  }

  try {
    const response = await fetch('https://api.dhan.co/v2/instruments/NSE_EQ', {
      headers: {
        'access-token': accessToken || '',
        'client-id':    clientId    || '',
      }
    });

    if (!response.ok) {
      // Fallback: return a broad list of NSE equity security IDs
      return res.json({ source: 'fallback', count: 0, data: [] });
    }

    const text = await response.text();
    const lines = text.trim().split('\n');
    const headers = lines[0].split(',');

    const secIdIdx  = headers.findIndex(h => h.toLowerCase().includes('security') && h.toLowerCase().includes('id') || h.toLowerCase() === 'securityid' || h.toLowerCase() === 'security_id' || h.toLowerCase() === 'sm_symbol_id');
    const symIdx    = headers.findIndex(h => h.toLowerCase().includes('symbol') || h.toLowerCase() === 'tradingsymbol' || h.toLowerCase() === 'sm_tradingsymbol');
    const nameIdx   = headers.findIndex(h => h.toLowerCase().includes('name') || h.toLowerCase() === 'sm_symbol_name' || h.toLowerCase() === 'instrument_name');

    const instruments = [];
    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(',');
      if (!cols[secIdIdx]) continue;
      const secId  = cols[secIdIdx]?.replace(/"/g,'').trim();
      const symbol = cols[symIdx]?.replace(/"/g,'').trim()  || secId;
      const name   = cols[nameIdx]?.replace(/"/g,'').trim() || symbol;
      if (secId && secId !== 'undefined') {
        instruments.push({ id: secId, symbol, name });
      }
    }

    nseInstrumentCache = instruments;
    cacheTime = Date.now();
    res.json({ source: 'fresh', count: instruments.length, data: instruments });

  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Proxy v2.0 running on port ${PORT}`));
