import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { join, extname, normalize } from 'node:path';
import { scanVault } from './parser.js';
import { analyzeGraph } from './graph.js';
import { validateFrontmatter } from './validate.js';
import { analyzeTitles } from './titles.js';
import { generateFixes, applyFix } from './fix.js';
import { loadConfig } from './config.js';

export interface Issue {
  kind: string;
  path: string;
  line?: number;
  message: string;
}

export function collectReport(vaultPath: string) {
  const config = loadConfig(vaultPath);
  const vault = scanVault(vaultPath);
  const graph = analyzeGraph(vault);
  const frontmatter = validateFrontmatter(vault, config.frontmatter ?? {});
  const titles = analyzeTitles(vault);
  const issues: Issue[] = [];
  for (const b of graph.brokenLinks) {
    issues.push({ kind: b.kind, path: b.sourcePath, line: b.line, message: `${b.kind === 'unresolved-embed' ? 'Unresolved embed' : 'Broken link'}: "${b.target}"` });
  }
  for (const o of graph.orphans) {
    issues.push({ kind: 'orphan', path: o.path, message: `Orphan note: "${o.title}" has no inbound links` });
  }
  for (const f of frontmatter) {
    issues.push({ kind: f.kind, path: f.path, message: f.message });
  }
  for (const d of titles.duplicates) {
    issues.push({ kind: d.kind, path: d.paths[0], message: `Duplicate ${d.kind === 'duplicate-h1' ? 'H1' : 'filename'} "${d.key}": ${d.paths.join(', ')}` });
  }
  const fixes = generateFixes(vault, { graph, frontmatter, titles });
  return {
    vault: vaultPath,
    issueCount: issues.length,
    issues,
    fixes: fixes.map((f) => ({ id: f.id, kind: f.kind, description: f.description, path: f.path, newPath: f.newPath })),
    _fixes: fixes,
  };
}

function sendJson(res: ServerResponse, status: number, body: unknown) {
  const data = JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
  res.end(data);
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (c) => { data += c; if (data.length > 1e6) reject(new Error('too large')); });
    req.on('end', () => resolve(data));
    req.on('error', reject);
  });
}

const MIME: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };

export function createDashboardServer(vaultPath: string, publicDir: string) {
  return createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? '/', 'http://localhost');
      if (url.pathname === '/api/report' && req.method === 'GET') {
        const report = collectReport(vaultPath);
        const { _fixes: _f, ...rest } = report;
        void _f;
        return sendJson(res, 200, rest);
      }
      if (url.pathname === '/api/fix' && req.method === 'POST') {
        const body = JSON.parse(await readBody(req)) as { fixId?: string };
        const report = collectReport(vaultPath);
        const fix = report._fixes.find((f) => f.id === body.fixId);
        if (!fix) return sendJson(res, 404, { error: 'fix not found' });
        applyFix(vaultPath, fix);
        const after = collectReport(vaultPath);
        const { _fixes: _f, ...rest } = after;
        void _f;
        return sendJson(res, 200, rest);
      }
      if (url.pathname === '/' || url.pathname === '/index.html') {
        const html = readFileSync(join(publicDir, 'index.html'), 'utf8');
        res.writeHead(200, { 'Content-Type': 'text/html' });
        return res.end(html);
      }
      // static assets
      const rel = normalize(url.pathname).replace(/^([/\\])+/, '');
      const file = join(publicDir, rel);
      if (!file.startsWith(publicDir) || !existsSync(file)) {
        res.writeHead(404); return res.end('not found');
      }
      res.writeHead(200, { 'Content-Type': MIME[extname(file)] ?? 'application/octet-stream' });
      return res.end(readFileSync(file));
    } catch (e) {
      sendJson(res, 500, { error: e instanceof Error ? e.message : String(e) });
    }
  });
}

export function startServer(vaultPath: string, port: number, publicDir: string) {
  const server = createDashboardServer(vaultPath, publicDir);
  return new Promise<void>((resolve) => {
    server.listen(port, () => {
      const addr = server.address();
      const p = typeof addr === 'object' && addr ? addr.port : port;
      console.log(`VaultLint dashboard: http://localhost:${p}/  (vault: ${vaultPath})`);
      resolve();
    });
  });
}
