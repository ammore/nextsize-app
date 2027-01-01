import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { serve } from '@hono/node-server';

// Load local .env.local when running locally (not needed in Docker/Lambda)
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const envPath = path.resolve(__dirname, '../.env.local');
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim();
    if (!process.env[key] && val) process.env[key] = val;
  }
}

const { app } = await import('./app.js');

const port = Number(process.env.PORT || 4000);
console.log(`Next Size API listening on http://localhost:${port}`);
serve({ fetch: app.fetch, port });
