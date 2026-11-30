import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { cpSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createDashboardServer } from '../src/server.js';

const FIXTURE = join(__dirname, 'fixtures', 'vault');
const PUBLIC = join(__dirname, '..', 'public');

let dir: string;
let server: ReturnType<typeof createDashboardServer>;
let base: string;

beforeEach(async () => {
  dir = join(tmpdir(), `vaultlint-srv-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  cpSync(FIXTURE, dir, { recursive: true });
  server = createDashboardServer(dir, PUBLIC);
  await new Promise<void>((r) => server.listen(0, () => r()));
  const addr = server.address();
  base = `http://127.0.0.1:${typeof addr === 'object' && addr ? addr.port : 0}`;
});
afterEach(async () => { await new Promise((r) => server.close(r)); rmSync(dir, { recursive: true, force: true }); });

describe('dashboard server', () => {
  it('serves index and report', async () => {
    const html = await fetch(`${base}/`).then((r) => r.text());
    expect(html).toContain('VaultLint');
    const report = await fetch(`${base}/api/report`).then((r) => r.json());
    expect(report.issueCount).toBeGreaterThan(0);
    expect(Array.isArray(report.fixes)).toBe(true);
  });
  it('applies a fix via POST', async () => {
    const report = await fetch(`${base}/api/report`).then((r) => r.json());
    const fix = report.fixes[0];
    const after = await fetch(`${base}/api/fix`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fixId: fix.id }) }).then((r) => r.json());
    expect(after.issueCount).toBeLessThan(report.issueCount);
  });
});
