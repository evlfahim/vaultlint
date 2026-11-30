import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { execFileSync } from 'node:child_process';
import { cpSync, rmSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const CLI = join(__dirname, '..', 'dist', 'cli.js');
const FIXTURE = join(__dirname, 'fixtures', 'vault');

let dir: string;
beforeEach(() => { dir = join(tmpdir(), `vaultlint-cli-${Date.now()}-${Math.random().toString(36).slice(2)}`); cpSync(FIXTURE, dir, { recursive: true }); });
afterEach(() => rmSync(dir, { recursive: true, force: true }));

function run(args: string[]) {
  try {
    const out = execFileSync('node', [CLI, ...args], { encoding: 'utf8' });
    return { code: 0, out };
  } catch (e: unknown) {
    const err = e as { status?: number; stdout?: string; stderr?: string };
    return { code: err.status ?? 1, out: (err.stdout ?? '') + (err.stderr ?? '') };
  }
}

describe('cli', () => {
  it('text output lists issues and exits 1', () => {
    const r = run(['scan', dir]);
    expect(r.code).toBe(1);
    expect(r.out).toContain('broken-link');
    expect(r.out).toContain('orphan');
  });
  it('json output parses', () => {
    const r = run(['scan', dir, '--format', 'json']);
    const parsed = JSON.parse(r.out);
    expect(parsed.issueCount).toBeGreaterThan(0);
    expect(Array.isArray(parsed.issues)).toBe(true);
  });
  it('sarif output parses', () => {
    const r = run(['scan', dir, '--format', 'sarif']);
    const parsed = JSON.parse(r.out);
    expect(parsed.version).toBe('2.1.0');
    expect(parsed.runs[0].results.length).toBeGreaterThan(0);
  });
  it('--fix applies fixes', () => {
    const r = run(['scan', dir, '--fix']);
    expect(r.out).toContain('Applied');
    const dupB = readFileSync(join(dir, 'notes', 'dup-b.md'), 'utf8');
    expect(dupB).toContain('# Same (notes)');
  });
});
