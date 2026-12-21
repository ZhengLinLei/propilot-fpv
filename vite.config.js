import { defineConfig } from 'vite';
import fs from 'node:fs';
import path from 'node:path';

// Dev-only endpoint used to save rendered map covers into public/covers/<id>.jpg
const coverSaver = {
  name: 'cover-saver',
  apply: 'serve',
  configureServer(server) {
    server.middlewares.use('/__cover', (req, res) => {
      const id = new URL(req.url, 'http://x').searchParams.get('id') || '';
      if (req.method !== 'POST' || !/^[a-z0-9_-]+$/.test(id)) { res.statusCode = 400; return res.end('bad'); }
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        const dir = path.resolve('public/covers');
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, id + '.jpg'), Buffer.concat(chunks));
        res.end('ok');
      });
    });
  },
};

// base './' makes every asset URL relative, so the build works at any path:
// https://<user>.github.io/<repo>/ (GitHub Pages), a sub-folder, or a domain root.
// Dev-only endpoint used by src/dev/trailer.js: POST /__frame?n=<index> saves trailer/frames/<index>.jpg,
// POST /__frame?reset clears the folder.
const frameSaver = {
  name: 'frame-saver',
  apply: 'serve',
  configureServer(server) {
    server.middlewares.use('/__frame', (req, res) => {
      const q = new URL(req.url, 'http://x').searchParams;
      const dir = path.resolve('trailer/frames');
      if (req.method !== 'POST') { res.statusCode = 400; return res.end('bad'); }
      if (q.has('reset')) { fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true }); return res.end('ok'); }
      const n = q.get('n') || '';
      if (!/^\d{1,6}$/.test(n)) { res.statusCode = 400; return res.end('bad'); }
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, n.padStart(5, '0') + '.jpg'), Buffer.concat(chunks));
        res.end('ok');
      });
    });
  },
};

export default defineConfig({ base: './', plugins: [coverSaver, frameSaver] });
