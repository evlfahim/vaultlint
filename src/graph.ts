import type { ParsedNote, Vault } from './parser.js';

export interface BrokenLink {
  kind: 'broken-link' | 'unresolved-embed';
  sourcePath: string;
  line: number;
  target: string;
  raw: string;
  suggestions: string[];
}

export interface OrphanNote {
  kind: 'orphan';
  path: string;
  title: string;
}

export interface GraphAnalysis {
  brokenLinks: BrokenLink[];
  orphans: OrphanNote[];
}

function normalize(s: string): string {
  return s.trim().toLowerCase();
}

function buildIndex(notes: ParsedNote[]) {
  const byPath = new Map<string, ParsedNote>();
  const byName = new Map<string, ParsedNote[]>();
  const byAlias = new Map<string, ParsedNote[]>();
  for (const n of notes) {
    byPath.set(normalize(n.path.replace(/\.md$/, '')), n);
    const name = n.path.split('/').pop()!.replace(/\.md$/, '');
    const list = byName.get(normalize(name)) ?? [];
    list.push(n);
    byName.set(normalize(name), list);
    for (const a of n.aliases) {
      const al = byAlias.get(normalize(a)) ?? [];
      al.push(n);
      byAlias.set(normalize(a), al);
    }
  }
  return { byPath, byName, byAlias };
}

function resolve(target: string, idx: ReturnType<typeof buildIndex>): ParsedNote | null {
  const t = normalize(target);
  if (!t) return null;
  const direct = idx.byPath.get(t);
  if (direct) return direct;
  const byName = idx.byName.get(t);
  if (byName && byName.length === 1) return byName[0];
  const byAlias = idx.byAlias.get(t);
  if (byAlias && byAlias.length === 1) return byAlias[0];
  // path-like target with .md
  const withExt = idx.byPath.get(t.replace(/\.md$/, ''));
  if (withExt) return withExt;
  return null;
}

function suggestions(target: string, notes: ParsedNote[]): string[] {
  const t = normalize(target);
  const scored: { path: string; score: number }[] = [];
  for (const n of notes) {
    const name = n.path.split('/').pop()!.replace(/\.md$/, '');
    const cands = [name, n.title, ...n.aliases].map(normalize);
    for (const c of cands) {
      if (!c) continue;
      if (c === t) continue;
      if (c.includes(t) || t.includes(c)) {
        scored.push({ path: n.path, score: 2 });
        break;
      }
      // simple Levenshtein-ish prefix score
      if (c.slice(0, 4) === t.slice(0, 4) && c.length > 2) scored.push({ path: n.path, score: 1 });
    }
  }
  const best = new Map<string, number>();
  for (const s of scored) best.set(s.path, Math.max(best.get(s.path) ?? 0, s.score));
  return [...best.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([p]) => p);
}

export function analyzeGraph(vault: Vault): GraphAnalysis {
  const notes = vault.notes;
  const idx = buildIndex(notes);
  const brokenLinks: BrokenLink[] = [];
  const inbound = new Set<string>();

  for (const note of notes) {
    const all = [...note.links, ...note.embeds];
    for (const link of all) {
      const resolved = resolve(link.target, idx);
      if (resolved) {
        inbound.add(resolved.path);
      } else {
        brokenLinks.push({
          kind: link.isEmbed ? 'unresolved-embed' : 'broken-link',
          sourcePath: note.path,
          line: link.line,
          target: link.target,
          raw: link.raw,
          suggestions: suggestions(link.target, notes),
        });
      }
    }
  }

  const orphans: OrphanNote[] = notes
    .filter((n) => !inbound.has(n.path))
    .map((n) => ({ kind: 'orphan' as const, path: n.path, title: n.title }));

  return { brokenLinks, orphans };
}
