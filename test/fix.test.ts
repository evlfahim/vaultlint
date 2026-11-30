import { describe, it, expect } from 'vitest';
import { mkdtempSync, rmSync, readFileSync, existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { scanVault } from '../src/index.js';
import { analyzeGraph } from '../src/graph.js';
import { validateFrontmatter } from '../src/validate.js';
import { analyzeTitles } from '../src/titles.js';
import { generateFixes, applyFix } from '../src/fix.js';

const FIXTURE = join(__dirname, 'fixtures', 'vault');

describe('fix engine', () => {
  it('generates missing-frontmatter fix for orphan note', () => {
    const vault = scanVault(FIXTURE);
    const issues = validateFrontmatter(vault, { required: { title: 'string' } });
    const fixes = generateFixes(vault, { frontmatter: issues });
    const fm = fixes.find((f) => f.kind === 'missing-frontmatter' && f.path === 'notes/orphan.md');
    expect(fm).toBeDefined();
    const out = fm!.apply(readFileSync(join(FIXTURE, 'notes/orphan.md'), 'utf8'));
    expect(out.startsWith('---\ntitle:')).toBe(true);
  });

  it('generates duplicate-h1 fix renaming second note', () => {
    const vault = scanVault(FIXTURE);
    const titles = analyzeTitles(vault);
    const fixes = generateFixes(vault, { titles });
    const h1 = fixes.find((f) => f.kind === 'duplicate-h1');
    expect(h1).toBeDefined();
    expect(h1!.path).toBe('notes/dup-b.md');
    const out = h1!.apply(readFileSync(join(FIXTURE, 'notes/dup-b.md'), 'utf8'));
    expect(out).toMatch(/^# Same \(notes\)/m);
  });

  it('generates duplicate-filename fix renaming second note', () => {
    const dir = mkdtempSync(join(tmpdir(), 'vaultlint-'));
    try {
      mkdirSync(join(dir, 'a'), { recursive: true });
      mkdirSync(join(dir, 'b'), { recursive: true });
      writeFileSync(join(dir, 'a/dup.md'), '# A' + String.fromCharCode(10));
      writeFileSync(join(dir, 'b/dup.md'), '# B' + String.fromCharCode(10));
      const vault = scanVault(dir);
      const titles = analyzeTitles(vault);
      const fixes = generateFixes(vault, { titles });
      const fn = fixes.find((f) => f.kind === 'duplicate-filename');
      expect(fn).toBeDefined();
      expect(fn!.newPath).toBe('b/dup-b.md');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('generates broken-link fix with suggestion', () => {
    const dir = mkdtempSync(join(tmpdir(), 'vaultlint-'));
    try {
      mkdirSync(join(dir, 'notes'), { recursive: true });
      writeFileSync(join(dir, 'notes/welcome.md'), '# Welcome\n\nSee [[welcome-x]].\n');
      writeFileSync(join(dir, 'notes/welcome-extra.md'), '# Welcome Extra\n');
      const vault = scanVault(dir);
      const graph = analyzeGraph(vault);
      const fixes = generateFixes(vault, { graph });
      const bl = fixes.find((f) => f.kind === 'broken-link');
      expect(bl).toBeDefined();
      expect(bl!.apply(readFileSync(join(dir, 'notes/welcome.md'), 'utf8'))).toContain('[[welcome-extra]]');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('applyFix writes content and renames file', () => {
    const dir = mkdtempSync(join(tmpdir(), 'vaultlint-'));
    try {
      writeFileSync(join(dir, 'a.md'), '# A\n');
      writeFileSync(join(dir, 'b.md'), '# B\n');
      const vault = scanVault(dir);
      analyzeTitles(vault);
      // force duplicate filename by renaming? Instead test applyFix directly
      applyFix(dir, {
        id: 't', kind: 'duplicate-filename', description: 'x', path: 'a.md', newPath: 'a-renamed.md',
        apply: (c) => c,
      });
      expect(existsSync(join(dir, 'a-renamed.md'))).toBe(true);
      expect(existsSync(join(dir, 'a.md'))).toBe(false);
      expect(vault.notes.length).toBe(2);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
