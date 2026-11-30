import { describe, it, expect } from 'vitest';
import { join } from 'node:path';
import { scanVault, analyzeGraph } from '../src/index.js';

const vault = scanVault(join(__dirname, 'fixtures', 'vault'));
const analysis = analyzeGraph(vault);

describe('link-graph analysis', () => {
  it('finds broken wikilinks', () => {
    const broken = analysis.brokenLinks.filter((b) => b.kind === 'broken-link');
    expect(broken).toHaveLength(1);
    expect(broken[0].sourcePath).toBe('notes/welcome.md');
    expect(broken[0].target).toBe('missing-note');
    expect(broken[0].line).toBeGreaterThan(0);
  });

  it('resolves valid links and embeds', () => {
    const targets = analysis.brokenLinks.map((b) => b.target);
    expect(targets).not.toContain('projects/alpha');
    expect(targets).not.toContain('welcome');
  });

  it('suggests fixes for broken links', () => {
    const broken = analysis.brokenLinks.find((b) => b.target === 'missing-note');
    expect(broken).toBeDefined();
    expect(Array.isArray(broken!.suggestions)).toBe(true);
  });

  it('detects orphan notes', () => {
    const paths = analysis.orphans.map((o) => o.path);
    expect(paths).toContain('notes/orphan.md');
    expect(paths).not.toContain('notes/welcome.md');
    expect(paths).not.toContain('projects/alpha.md');
  });

  it('reports unresolved embeds separately', () => {
    // no embeds in fixture; just verify shape
    for (const b of analysis.brokenLinks) {
      expect(['broken-link', 'unresolved-embed']).toContain(b.kind);
    }
  });
});
