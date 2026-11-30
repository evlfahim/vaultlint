import { describe, it, expect } from 'vitest';
import { join } from 'node:path';
import { writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { scanVault, parseNote } from '../src/parser.js';

const vault = join(__dirname, 'fixtures', 'vault');

describe('scanVault', () => {
  it('finds all markdown notes', () => {
    const v = scanVault(vault);
    expect(v.notes.length).toBe(5);
    expect(v.notes.map(n => n.path).sort()).toEqual([
      'notes/dup-a.md', 'notes/dup-b.md', 'notes/orphan.md', 'notes/welcome.md', 'projects/alpha.md',
    ]);
  });

  it('parses frontmatter, H1, links, aliases', () => {
    const v = scanVault(vault);
    const welcome = v.notes.find(n => n.path === 'notes/welcome.md')!;
    expect(welcome.frontmatter).toEqual({ title: 'Welcome', tags: ['meta'] });
    expect(welcome.h1).toBe('Welcome');
    expect(welcome.title).toBe('Welcome');
    expect(welcome.tags).toEqual(['meta']);
    expect(welcome.links.map(l => l.target)).toEqual(['projects/alpha', 'missing-note']);
    expect(welcome.links[0].line).toBeGreaterThan(0);
  });

  it('handles notes without frontmatter', () => {
    const v = scanVault(vault);
    const orphan = v.notes.find(n => n.path === 'notes/orphan.md')!;
    expect(orphan.frontmatter).toBeNull();
    expect(orphan.h1).toBe('Orphan');
    expect(orphan.title).toBe('Orphan');
    expect(orphan.links).toEqual([]);
  });

  it('falls back to filename for title when no frontmatter/H1', () => {
    const note = parseNote(join(vault, 'notes', 'orphan.md'), vault);
    expect(note.title).toBe('Orphan');
  });
});

describe('parseNote edge cases', () => {
  it('parses embeds, aliases, headings and blocks', () => {
    const dir = mkdtempSync(join(tmpdir(), 'vl-'));
    const p = join(dir, 'n.md');
    writeFileSync(p, '---\ntitle: T\naliases: [A, B]\n---\n# T\nSee [[other|alias]] and ![[img.png|300]] and [[note#Heading]] and [[note^block]].\n');
    const note = parseNote(p, dir);
    expect(note.aliases).toEqual(['A', 'B']);
    expect(note.links[0]).toMatchObject({ target: 'other', alias: 'alias' });
    expect(note.embeds[0]).toMatchObject({ target: 'img.png', alias: '300', isEmbed: true });
    expect(note.links[1]).toMatchObject({ target: 'note', heading: 'Heading' });
    expect(note.links[2]).toMatchObject({ target: 'note', block: 'block' });
    rmSync(dir, { recursive: true, force: true });
  });

  it('reports frontmatter parse errors', () => {
    const dir = mkdtempSync(join(tmpdir(), 'vl-'));
    const p = join(dir, 'bad.md');
    writeFileSync(p, '---\n: bad: [\n---\n# Bad\n');
    const note = parseNote(p, dir);
    expect(note.frontmatter).toBeNull();
    expect(note.frontmatterError).toBeTruthy();
    rmSync(dir, { recursive: true, force: true });
  });
});
