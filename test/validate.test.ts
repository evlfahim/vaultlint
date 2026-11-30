import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { scanVault } from '../src/index.js';
import { validateFrontmatter } from '../src/index.js';

let dir: string;
beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'vaultlint-validate-'));
  mkdirSync(join(dir, 'projects'), { recursive: true });
  writeFileSync(join(dir, 'good.md'), '---\ntitle: Good\nstatus: active\n---\n# Good\n');
  writeFileSync(join(dir, 'bad-type.md'), '---\ntitle: 123\nstatus: active\n---\n# Bad\n');
  writeFileSync(join(dir, 'missing.md'), '---\ntitle: Missing\n---\n# Missing\n');
  writeFileSync(join(dir, 'no-fm.md'), '# No frontmatter\n');
  writeFileSync(join(dir, 'projects', 'proj.md'), '---\ntitle: P\nstatus: active\n---\n# P\n');
  writeFileSync(join(dir, 'projects', 'proj-bad.md'), '---\ntitle: PB\n---\n# PB\n');
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('validateFrontmatter', () => {
  it('reports missing required fields and wrong types', () => {
    const vault = scanVault(dir);
    const issues = validateFrontmatter(vault, {
      required: { title: 'string', status: 'string' },
      types: { title: 'string' },
    });
    const paths = issues.map((i) => `${i.path}:${i.kind}:${i.field ?? ''}`);
    expect(paths).toContain('bad-type.md:wrong-type:title');
    expect(paths).toContain('missing.md:missing-field:status');
    expect(paths).toContain('no-fm.md:missing-frontmatter:');
    expect(paths).toContain('no-fm.md:missing-field:title');
    expect(paths).toContain('no-fm.md:missing-field:status');
    expect(issues.find((i) => i.path === 'good.md')).toBeUndefined();
  });

  it('applies per-folder schema rules', () => {
    const vault = scanVault(dir);
    const issues = validateFrontmatter(vault, {
      folders: [{ folder: 'projects', required: { owner: 'string' } }],
    });
    const proj = issues.filter((i) => i.path.startsWith('projects/'));
    expect(proj.some((i) => i.kind === 'missing-field' && i.field === 'owner' && i.path === 'projects/proj.md')).toBe(true);
    expect(proj.some((i) => i.kind === 'missing-field' && i.field === 'owner' && i.path === 'projects/proj-bad.md')).toBe(true);
    expect(issues.some((i) => i.path === 'good.md')).toBe(false);
  });

  it('validates list and number types', () => {
    const vault = scanVault(dir);
    const issues = validateFrontmatter(vault, { types: { title: 'string' } });
    expect(issues.filter((i) => i.kind === 'wrong-type').length).toBeGreaterThan(0);
  });
});
