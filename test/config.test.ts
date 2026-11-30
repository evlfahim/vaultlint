import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { loadConfig } from '../src/config.js';
import { scanVault } from '../src/parser.js';
import { validateFrontmatter } from '../src/validate.js';

let dir: string;
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'vaultlint-cfg-')); });
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('config', () => {
  it('returns empty config when file absent', () => {
    expect(loadConfig(dir)).toEqual({});
  });
  it('loads .vaultlint.json and applies per-folder overrides', () => {
    mkdirSync(join(dir, 'projects'), { recursive: true });
    writeFileSync(join(dir, '.vaultlint.json'), JSON.stringify({
      frontmatter: {
        required: { title: 'string' },
        folders: [{ folder: 'projects', required: { status: 'string' } }],
      },
    }));
    writeFileSync(join(dir, 'a.md'), '# A\n');
    writeFileSync(join(dir, 'projects', 'b.md'), '---\ntitle: B\n---\n# B\n');
    const config = loadConfig(dir);
    const vault = scanVault(dir);
    const issues = validateFrontmatter(vault, config.frontmatter ?? {});
    const paths = issues.map((i) => `${i.path}:${i.kind}:${i.field ?? ''}`);
    expect(paths).toContain('a.md:missing-frontmatter:');
    expect(paths).toContain('projects/b.md:missing-field:status');
  });
  it('throws on invalid JSON', () => {
    writeFileSync(join(dir, '.vaultlint.json'), 'not json');
    expect(() => loadConfig(dir)).toThrow();
  });
});
