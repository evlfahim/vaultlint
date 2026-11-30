#!/usr/bin/env node
import { Command } from 'commander';
import { existsSync } from 'node:fs';
import { scanVault } from './parser.js';
import { analyzeGraph } from './graph.js';
import { validateFrontmatter } from './validate.js';
import { analyzeTitles } from './titles.js';
import { generateFixes, applyFix } from './fix.js';
import { startServer } from './server.js';
import { VERSION } from './index.js';
import { loadConfig } from './config.js';

interface Issue {
  kind: string;
  path: string;
  line?: number;
  message: string;
}

function collectIssues(vaultPath: string) {
  const config = loadConfig(vaultPath);
  const vault = scanVault(vaultPath);
  const graph = analyzeGraph(vault);
  const frontmatter = validateFrontmatter(vault, config.frontmatter ?? {});
  const titles = analyzeTitles(vault);
  const issues: Issue[] = [];
  for (const b of graph.brokenLinks) {
    issues.push({ kind: b.kind, path: b.sourcePath, line: b.line, message: `${b.kind === 'unresolved-embed' ? 'Unresolved embed' : 'Broken link'}: "${b.target}"` });
  }
  for (const o of graph.orphans) {
    issues.push({ kind: 'orphan', path: o.path, message: `Orphan note: "${o.title}" has no inbound links` });
  }
  for (const f of frontmatter) {
    issues.push({ kind: f.kind, path: f.path, message: f.message });
  }
  for (const d of titles.duplicates) {
    issues.push({ kind: d.kind, path: d.paths[0], message: `Duplicate ${d.kind === 'duplicate-h1' ? 'H1' : 'filename'} "${d.key}": ${d.paths.join(', ')}` });
  }
  return { vault, graph, frontmatter, titles, issues };
}

function toSarif(vaultPath: string, issues: Issue[]) {
  const rules = new Map<string, { id: string; name: string; shortDescription: { text: string } }>();
  for (const i of issues) {
    if (!rules.has(i.kind)) rules.set(i.kind, { id: i.kind, name: i.kind, shortDescription: { text: i.kind } });
  }
  return {
    version: '2.1.0',
    $schema: 'https://json.schemastore.org/sarif-2.1.0.json',
    runs: [{
      tool: { driver: { name: 'vaultlint', version: VERSION, rules: [...rules.values()] } },
      results: issues.map((i) => ({
        ruleId: i.kind,
        level: 'warning',
        message: { text: i.message },
        locations: [{ physicalLocation: { artifactLocation: { uri: i.path }, region: i.line ? { startLine: i.line } : undefined } }],
      })),
    }],
  };
}

function printText(issues: Issue[], fixesCount: number) {
  if (issues.length === 0) { console.log('No issues found.'); return; }
  const byKind = new Map<string, Issue[]>();
  for (const i of issues) { const l = byKind.get(i.kind) ?? []; l.push(i); byKind.set(i.kind, l); }
  for (const [kind, list] of [...byKind.entries()].sort()) {
    console.log(`\n${kind} (${list.length})`);
    for (const i of list) console.log(`  ${i.path}${i.line ? `:${i.line}` : ''}  ${i.message}`);
  }
  console.log(`\n${issues.length} issue(s), ${fixesCount} fix(es) available.`);
}

const program = new Command();
program.name('vaultlint').description('Offline Obsidian-aware vault linter').version(VERSION);

program
  .command('scan')
  .description('Scan a vault and report issues')
  .argument('<vault>', 'path to vault root')
  .option('--format <fmt>', 'text | json | sarif', 'text')
  .option('--fix', 'apply one-click fixes', false)
  .action((vaultPath: string, opts: { format: string; fix: boolean }) => {
    if (!existsSync(vaultPath)) { console.error(`Vault not found: ${vaultPath}`); process.exit(2); }
    const { vault, graph, frontmatter, titles, issues } = collectIssues(vaultPath);
    const fixes = generateFixes(vault, { graph, frontmatter, titles });

    if (opts.fix) {
      for (const fix of fixes) applyFix(vaultPath, fix);
    }

    if (opts.format === 'json') {
      console.log(JSON.stringify({ vault: vaultPath, issueCount: issues.length, issues, fixes: fixes.map((f) => ({ id: f.id, kind: f.kind, description: f.description, path: f.path, newPath: f.newPath })) }, null, 2));
    } else if (opts.format === 'sarif') {
      console.log(JSON.stringify(toSarif(vaultPath, issues), null, 2));
    } else {
      printText(issues, fixes.length);
      if (opts.fix) console.log(`Applied ${fixes.length} fix(es).`);
    }
    process.exit(issues.length > 0 ? 1 : 0);
  });

program
  .command('serve')
  .description('Start local web dashboard')
  .argument('<vault>', 'path to vault root')
  .option('--port <port>', 'port to listen on', '4173')
  .action(async (vaultPath: string, opts: { port: string }) => {
    if (!existsSync(vaultPath)) { console.error(`Vault not found: ${vaultPath}`); process.exit(2); }
    const { fileURLToPath } = await import('node:url');
    const { dirname, join } = await import('node:path');
    const publicDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
    await startServer(vaultPath, parseInt(opts.port, 10), publicDir);
  });

program.parseAsync(process.argv);
