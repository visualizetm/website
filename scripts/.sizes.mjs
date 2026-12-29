import { build } from 'vite'; import { gzipSync } from 'node:zlib'; import fs from 'node:fs';
const min = Number(process.argv[2]) || 4000;
const r = await build({ logLevel: 'error', build: { write: false, rollupOptions: { output: { experimentalMinChunkSize: min } } } });
const out = (Array.isArray(r) ? r[0] : r).output; const chunks = out.filter(o => o.type === 'chunk'); const by = new Map(chunks.map(c => [c.fileName, c]));
const html = out.find(o => o.fileName === 'index.html')?.source || ''; const m = /name="vz-app-chunks" content="([^"]*)"/.exec(html); const files = Object.fromEntries((m?.[1] || '').split(';').map(s => s.split('=')));
const entry = chunks.find(c => c.isEntry); const core = [entry.fileName, ...(files.core || '').split(' ').filter(Boolean).map(f => `assets/${f}.js`)];
let total = 0; for (const f of core) { const c = by.get(f); const g = gzipSync(c.code).length; total += g; console.log((g / 1024).toFixed(1).padStart(6), f); if (process.argv[3]) for (const [id, x] of Object.entries(c.modules).sort((a, b) => b[1].renderedLength - a[1].renderedLength).slice(0, Number(process.argv[3]))) if (x.renderedLength > 1200) console.log('          ', String(x.renderedLength).padStart(7), id.replace(process.cwd(), '').replace(/^.*node_modules/, 'nm')); }
console.log(core.length, 'files', (total / 1024).toFixed(1), 'KB');
