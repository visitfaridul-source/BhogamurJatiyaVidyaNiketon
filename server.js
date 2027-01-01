import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import 'dotenv/config';
import { registerTtsRoutes } from './server/tts.js';

const app = express();
const PORT = process.env.PORT || 3000;

// Derive __dirname in ES Modules context
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

app.use(express.json({ limit: '1mb' }));
app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));
registerTtsRoutes(app);

// Never rewrite unknown /api/* calls to index.html
app.all('/api/*', (_req, res) => {
  res.status(404).json({ error: 'API route not found.' });
});

// Serve static assets from Vite's build output (dist/)
app.use(
  '/audio',
  express.static(path.join(__dirname, 'dist', 'audio'), {
    acceptRanges: true,
    maxAge: '365d',
    immutable: true,
  })
);
app.use(express.static(path.join(__dirname, 'dist')));

// Support React Router client-side routes by rewriting all fallback requests to index.html
app.get('*', (_req, res) => {
  res.sendFile(path.join(__dirname, 'dist', 'index.html'));
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Production server running and listening on port ${PORT}`);
});
