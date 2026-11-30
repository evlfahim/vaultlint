import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { Vault } from './parser.js';
import type { GraphAnalysis } from './graph.js';
import type { FrontmatterIssue } from './validate.js';
import type { TitleAnalysis } from './titles.js';

export interface Fix {
  id: string;
  kind: 'missing-frontmatter' | 'missing-field' | 'duplicate-h1' | 'duplicate-filename' | 'broken-link';
  description: string;
  /** Vault-relative path of the file to modify */
  path: string;
  /** Optional new path (for renames) */
  newPath?: string;
  /** Pure content transform (ignored when newPath is set and content unchanged) */
  apply: (content: string) => string;
}

function folderOf(path: string): string {
  const idx = path.lastIndexOf('/');
  return idx >= 0 ? path.slice(0, idx) : '';
}

function fileName(path: string): string {
  return path.split('/').pop()!.replace(/\.md$/, '');
}

function insertFrontmatter(content: string, fields: string[]): string {
  const block = `---\n${fields.join('\n')}\n---\n\n`;
  return block + content;
}

function addFieldToFrontmatter(content: string, field: string, value: string): string {
  const m = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!m) return insertFrontmatter(content, [`${field}: ${value}`]);
  const newBlock = m[1].replace(/\s*$/, '') + `\n${field}: ${value}`;
  return content.replace(m[0], `---\n${newBlock}\n---`);
}

function yamlScalar(s: string): string {
  if (/^[A-Za-z0-9_./-]+$/.test(s)) return s;
  return JSON.stringify(s);
}

export function generateFixes(
  vault: Vault,
  opts: {
    graph?: GraphAnalysis;
    frontmatter?: FrontmatterIssue[];
    titles?: TitleAnalysis;
  } = {},
): Fix[] {
  const fixes: Fix[] = [];
  const notesByPath = new Map(vault.notes.map((n) => [n.path, n]));

  // missing frontmatter / missing field
  for (const issue of opts.frontmatter ?? []) {
    const note = notesByPath.get(issue.path);
    if (!note) continue;
    if (issue.kind === 'missing-frontmatter') {
      fixes.push({
        id: `missing-frontmatter:${issue.path}`,
        kind: 'missing-frontmatter',
        description: `Add frontmatter block to "${note.title}"`,
        path: issue.path,
        apply: (content) => insertFrontmatter(content, [`title: ${yamlScalar(note.title)}`]),
      });
    } else if (issue.kind === 'missing-field' && issue.field) {
      const field = issue.field;
      fixes.push({
        id: `missing-field:${issue.path}:${field}`,
        kind: 'missing-field',
        description: `Add missing field "${field}" to "${note.title}"`,
        path: issue.path,
        apply: (content) => addFieldToFrontmatter(content, field, yamlScalar(note.title)),
      });
    }
  }

  // duplicate titles
  for (const dup of opts.titles?.duplicates ?? []) {
    if (dup.kind === 'duplicate-h1') {
      dup.paths.forEach((p, i) => {
        if (i === 0) return; // keep first
        const note = notesByPath.get(p);
        if (!note) return;
        const folder = folderOf(p);
        const suffix = folder ? ` (${folder.split('/').pop()})` : ` (${i + 1})`;
        const newH1 = `${dup.key}${suffix}`;
        fixes.push({
          id: `duplicate-h1:${p}`,
          kind: 'duplicate-h1',
          description: `Rename H1 in "${note.title}" to "${newH1}"`,
          path: p,
          apply: (content) => content.replace(/^#\s+.+$/m, `# ${newH1}`),
        });
      });
    } else if (dup.kind === 'duplicate-filename') {
      dup.paths.forEach((p, i) => {
        if (i === 0) return;
        const folder = folderOf(p);
        const name = fileName(p);
        const newName = folder ? `${name}-${folder.split('/').pop()}` : `${name}-${i + 1}`;
        const newPath = folder ? `${folder}/${newName}.md` : `${newName}.md`;
        fixes.push({
          id: `duplicate-filename:${p}`,
          kind: 'duplicate-filename',
          description: `Rename "${name}.md" to "${newName}.md"`,
          path: p,
          newPath,
          apply: (content) => content,
        });
      });
    }
  }

  // broken links: replace target with top suggestion
  for (const link of opts.graph?.brokenLinks ?? []) {
    const suggestion = link.suggestions.find((p) => p !== link.sourcePath);
    if (!suggestion) continue;
    const targetName = fileName(suggestion);
    fixes.push({
      id: `broken-link:${link.sourcePath}:${link.line}`,
      kind: 'broken-link',
      description: `Fix link "${link.target}" → "${targetName}" in "${link.sourcePath}"`,
      path: link.sourcePath,
      apply: (content) => content.replace(link.raw, link.raw.replace(link.target, targetName)),
    });
  }

  return fixes;
}

export function applyFix(vaultRoot: string, fix: Fix): void {
  const abs = join(vaultRoot, fix.path);
  const content = readFileSync(abs, 'utf8');
  const newContent = fix.apply(content);
  if (fix.newPath) {
    const newAbs = join(vaultRoot, fix.newPath);
    mkdirSync(dirname(newAbs), { recursive: true });
    writeFileSync(newAbs, newContent);
    rmSync(abs);
  } else {
    writeFileSync(abs, newContent);
  }
}
