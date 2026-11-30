import type { Vault } from './parser.js';

export interface DuplicateTitle {
  kind: 'duplicate-filename' | 'duplicate-h1';
  key: string;
  paths: string[];
}

export interface TitleAnalysis {
  duplicates: DuplicateTitle[];
}

function normalize(s: string): string {
  return s.trim().toLowerCase().replace(/\s+/g, ' ');
}

function fileName(path: string): string {
  return path.split('/').pop()!.replace(/\.md$/, '');
}

export function analyzeTitles(vault: Vault): TitleAnalysis {
  const notes = vault.notes;
  const duplicates: DuplicateTitle[] = [];

  // filename duplicates
  const byName = new Map<string, { key: string; paths: string[] }>();
  for (const n of notes) {
    const name = fileName(n.path);
    const nk = normalize(name);
    const entry = byName.get(nk) ?? { key: name, paths: [] };
    entry.paths.push(n.path);
    byName.set(nk, entry);
  }
  for (const e of byName.values()) {
    if (e.paths.length > 1) duplicates.push({ kind: 'duplicate-filename', key: e.key, paths: e.paths });
  }

  // H1 duplicates
  const byH1 = new Map<string, { key: string; paths: string[] }>();
  for (const n of notes) {
    if (!n.h1) continue;
    const nk = normalize(n.h1);
    const entry = byH1.get(nk) ?? { key: n.h1, paths: [] };
    entry.paths.push(n.path);
    byH1.set(nk, entry);
  }
  for (const e of byH1.values()) {
    if (e.paths.length > 1) duplicates.push({ kind: 'duplicate-h1', key: e.key, paths: e.paths });
  }

  duplicates.sort((a, b) => a.kind.localeCompare(b.kind) || a.key.localeCompare(b.key));
  return { duplicates };
}
