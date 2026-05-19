const express = require('express');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json());

// Health check
app.get('/', (req, res) => {
  res.json({ status: 'Dhan Proxy running!' });
});

// Proxy endpoint — HTML page हा URL call करेल
app.post('/api/ltp', async (req, res) => {
  const clientId    = req.headers['client-id'];
  const accessToken = req.headers['access-token'];

  if (!clientId || !accessToken) {
    return res.status(400).json({ error: 'client-id आणि access-token headers पाठवा' });
  }

  try {
    const response = await fetch('https://api.dhan.co/v2/marketfeed/ltp', {
      method: 'POST',
      headers: {
        'Content-Type':  'application/json',
        'access-token':  accessToken,
        'client-id':     clientId,
      },
      body: JSON.stringify(req.body),
    });

    const data = await response.json();
    res.status(response.status).json(data);

  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Proxy running on port ${PORT}`));
