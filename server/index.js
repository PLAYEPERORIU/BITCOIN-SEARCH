import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { config, MODES } from './config.js';
import { BitcoinSearchAgent } from './agent.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const app = express();
const agent = new BitcoinSearchAgent(config, MODES);
const streamClients = new Set();

app.disable('x-powered-by');
app.use(express.json({ limit: '16kb' }));

const asyncRoute = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'BITCOIN SEARCH', running: agent.running, time: new Date().toISOString() });
});

app.get('/api/state', (_req, res) => {
  res.json(agent.getState());
});

app.get('/api/stream', (req, res) => {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.write(`event: state\ndata: ${JSON.stringify(agent.getState())}\n\n`);
  streamClients.add(res);
  const heartbeat = setInterval(() => res.write(': heartbeat\n\n'), 25_000);
  req.on('close', () => {
    clearInterval(heartbeat);
    streamClients.delete(res);
  });
});

const sendState = (state) => {
  const payload = `event: state\ndata: ${JSON.stringify(state)}\n\n`;
  for (const client of streamClients) client.write(payload);
};
const sendAlert = (alert) => {
  const payload = `event: alert\ndata: ${JSON.stringify(alert)}\n\n`;
  for (const client of streamClients) client.write(payload);
};
agent.on('state', sendState);
agent.on('alert', sendAlert);

app.post('/api/agent/control', (req, res) => {
  if (typeof req.body?.running !== 'boolean') return res.status(400).json({ error: 'running must be a boolean.' });
  agent.setRunning(req.body.running);
  res.json(agent.getState());
});

app.put('/api/agent/mode', (req, res) => {
  if (!MODES[req.body?.mode]) return res.status(400).json({ error: 'Mode must be low, medium, or high.' });
  agent.setMode(req.body.mode);
  res.json(agent.getState());
});

app.post('/api/agent/analyze', asyncRoute(async (_req, res) => {
  await agent.runNow();
  res.json(agent.getState());
}));

app.post('/api/feed/retry', asyncRoute(async (_req, res) => {
  await agent.retryLive();
  res.json(agent.getState());
}));

app.post('/api/settings/nvidia', asyncRoute(async (req, res) => {
  await agent.setNvidiaConfig({ apiKey: req.body?.apiKey, model: req.body?.model });
  res.json(agent.getState());
}));

app.delete('/api/settings/nvidia', (_req, res) => {
  agent.clearNvidiaKey();
  res.json(agent.getState());
});

app.patch('/api/settings', (req, res) => {
  agent.updateSettings(req.body || {});
  res.json(agent.getState());
});

app.get('/api/history', asyncRoute(async (req, res) => {
  res.json(await agent.getHistory(String(req.query.range || '1D')));
}));

app.post('/api/alerts/read', (_req, res) => {
  agent.markAlertsRead();
  res.json(agent.getState());
});

app.use('/api', (_req, res) => res.status(404).json({ error: 'API route not found.' }));

app.use((error, _req, res, _next) => {
  const status = Number(error.status) >= 400 && Number(error.status) < 500 ? Number(error.status) : 400;
  res.status(status).json({ error: error.message || 'The request could not be completed.' });
});

if (config.isProduction) {
  const dist = path.join(root, 'dist');
  app.use(express.static(dist));
  app.get('*', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
} else {
  const { createServer } = await import('vite');
  const vite = await createServer({
    root,
    server: { middlewareMode: true, allowedHosts: true },
    appType: 'spa',
  });
  app.use(vite.middlewares);
}

const server = app.listen(config.port, config.host, () => {
  console.log(`BITCOIN SEARCH is running at http://${config.host}:${config.port}`);
  console.log(`CoinMarketCap key required: false · Default cadence: ${MODES[agent.mode].rpm} requests/min`);
  console.log(`NVIDIA Nemotron: ${agent.apiKey ? 'private key loaded' : 'connect a key in Settings or .env.local'}`);
  agent.start();
});

function shutdown() {
  agent.stop();
  for (const client of streamClients) client.end();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 3_000).unref();
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
