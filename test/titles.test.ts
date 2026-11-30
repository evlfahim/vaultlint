import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { scanVault } from '../src/index.js';
import { analyzeTitles } from '../src/titles.js';

describe('analyzeTitles', () => {
  let dir: string;
  beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'vaultlint-titles-')); });
  afterEach(() => { rmSync(dir, { recursive: true, force: true }); });

  function write(rel: string, content: string) {
    const p = join(dir, rel);
    mkdirSync(join(p, '..'), { recursive: true });
    writeFileSync(p, content);
  }

  it('detects duplicate H1 across notes', () => {
    write('a.md', '# Same\n');
    write('b.md', '# same\n');
    write('c.md', '# Different\n');
    const r = analyzeTitles(scanVault(dir));
    const h1 = r.duplicates.filter(d => d.kind === 'duplicate-h1');
    expect(h1).toHaveLength(1);
    expect(h1[0].paths.sort()).toEqual(['a.md', 'b.md']);
  });

  it('detects duplicate filenames in different folders', () => {
    write('x/note.md', '# X\n');
    write('y/note.md', '# Y\n');
    const r = analyzeTitles(scanVault(dir));
    const fn = r.duplicates.filter(d => d.kind === 'duplicate-filename');
    expect(fn).toHaveLength(1);
    expect(fn[0].paths.sort()).toEqual(['x/note.md', 'y/note.md']);
  });

  it('ignores notes without H1', () => {
    write('a.md', 'no heading\n');
    write('b.md', 'no heading\n');
    const r = analyzeTitles(scanVault(dir));
    expect(r.duplicates.filter(d => d.kind === 'duplicate-h1')).toHaveLength(0);
  });

  it('fixture vault reports duplicate H1 for dup-a/dup-b', () => {
    const r = analyzeTitles(scanVault('test/fixtures/vault'));
    const h1 = r.duplicates.filter(d => d.kind === 'duplicate-h1');
    expect(h1.some(d => d.paths.sort().join(',') === 'notes/dup-a.md,notes/dup-b.md')).toBe(true);
  });
});
