import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { load as parseYaml } from 'js-yaml';

export interface Wikilink {
  raw: string;
  target: string;
  alias: string | null;
  heading: string | null;
  block: string | null;
  line: number;
  isEmbed: boolean;
}

export interface ParsedNote {
  /** Vault-relative posix path, e.g. "notes/welcome.md" */
  path: string;
  absolutePath: string;
  /** Frontmatter object (null if absent or unparseable) */
  frontmatter: Record<string, unknown> | null;
  frontmatterError: string | null;
  /** First H1 heading text */
  h1: string | null;
  /** Aliases from frontmatter (alias/aliases) */
  aliases: string[];
  /** Tags from frontmatter */
  tags: string[];
  links: Wikilink[];
  embeds: Wikilink[];
  /** Derived title: frontmatter title > H1 > filename */
  title: string;
}

export interface Vault {
  root: string;
  notes: ParsedNote[];
}

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const p = join(dir, entry);
    const st = statSync(p);
    if (st.isDirectory()) {
      if (entry === '.obsidian' || entry.startsWith('.')) continue;
      out.push(...walk(p));
    } else if (entry.endsWith('.md')) {
      out.push(p);
    }
  }
  return out;
}

function parseFrontmatter(content: string): { data: Record<string, unknown> | null; error: string | null; body: string } {
  const m = content.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!m) return { data: null, error: null, body: content };
  try {
    const data = parseYaml(m[1]);
    if (data === null || typeof data !== 'object' || Array.isArray(data)) {
      return { data: null, error: 'frontmatter is not a mapping', body: content.slice(m[0].length) };
    }
    return { data: data as Record<string, unknown>, error: null, body: content.slice(m[0].length) };
  } catch (e) {
    return { data: null, error: e instanceof Error ? e.message : String(e), body: content.slice(m[0].length) };
  }
}

function parseWikilinks(body: string): { links: Wikilink[]; embeds: Wikilink[] } {
  const links: Wikilink[] = [];
  const embeds: Wikilink[] = [];
  const re = /(!?)\[\[([^\]]+)\]\]/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(body)) !== null) {
    const isEmbed = match[1] === '!';
    const inner = match[2].trim();
    const line = body.slice(0, match.index).split(/\r?\n/).length;
    const pipeIdx = inner.indexOf('|');
    const targetPart = pipeIdx >= 0 ? inner.slice(0, pipeIdx) : inner;
    const alias = pipeIdx >= 0 ? inner.slice(pipeIdx + 1).trim() || null : null;
    let target = targetPart;
    let heading: string | null = null;
    let block: string | null = null;
    const headingIdx = targetPart.indexOf('#');
    if (headingIdx >= 0) {
      target = targetPart.slice(0, headingIdx).trim();
      const rest = targetPart.slice(headingIdx + 1);
      const blockIdx = rest.indexOf('^');
      if (blockIdx >= 0) {
        heading = rest.slice(0, blockIdx).trim() || null;
        block = rest.slice(blockIdx + 1).trim() || null;
      } else {
        heading = rest.trim() || null;
      }
    } else {
      const blockIdx = targetPart.indexOf('^');
      if (blockIdx >= 0) {
        target = targetPart.slice(0, blockIdx).trim();
        block = targetPart.slice(blockIdx + 1).trim() || null;
      }
    }
    const link: Wikilink = { raw: match[0], target, alias, heading, block, line, isEmbed };
    (isEmbed ? embeds : links).push(link);
  }
  return { links, embeds };
}

function extractH1(body: string): string | null {
  for (const line of body.split(/\r?\n/)) {
    const m = line.match(/^#\s+(.+?)\s*#*\s*$/);
    if (m) return m[1].trim();
  }
  return null;
}

function asStringArray(v: unknown): string[] {
  if (v === undefined || v === null) return [];
  if (Array.isArray(v)) return v.map((x) => String(x)).filter(Boolean);
  return [String(v)];
}

export function parseNote(absolutePath: string, vaultRoot: string): ParsedNote {
  const content = readFileSync(absolutePath, 'utf8');
  const { data, error, body } = parseFrontmatter(content);
  const { links, embeds } = parseWikilinks(body);
  const h1 = extractH1(body);
  const aliases = data ? [...asStringArray(data['aliases']), ...asStringArray(data['alias'])] : [];
  const tags = data ? asStringArray(data['tags']) : [];
  const fmTitle = data && typeof data['title'] === 'string' ? data['title'] : null;
  const rel = relative(vaultRoot, absolutePath).split('\\').join('/');
  const fileName = rel.split('/').pop()!.replace(/\.md$/, '');
  return {
    path: rel,
    absolutePath,
    frontmatter: data,
    frontmatterError: error,
    h1,
    aliases,
    tags,
    links,
    embeds,
    title: fmTitle ?? h1 ?? fileName,
  };
}

export function scanVault(root: string): Vault {
  const files = walk(root).sort();
  const notes = files.map((f) => parseNote(f, root));
  return { root, notes };
}
