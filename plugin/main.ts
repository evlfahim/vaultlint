import { Plugin, Notice, Modal, Setting, type App } from 'obsidian';
import {
  scanVault,
  analyzeGraph,
  validateFrontmatter,
  analyzeTitles,
  generateFixes,
  applyFix,
  loadConfig,
  type Fix,
} from '../src/index.js';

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
  for (const f of frontmatter) issues.push({ kind: f.kind, path: f.path, message: f.message });
  for (const d of titles.duplicates) {
    issues.push({ kind: d.kind, path: d.paths[0], message: `Duplicate ${d.kind === 'duplicate-h1' ? 'H1' : 'filename'} "${d.key}": ${d.paths.join(', ')}` });
  }
  const fixes = generateFixes(vault, { graph, frontmatter, titles });
  return { issues, fixes };
}

class VaultLintModal extends Modal {
  private plugin: VaultLintPlugin;
  constructor(app: App, plugin: VaultLintPlugin) {
    super(app);
    this.plugin = plugin;
  }
  onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.createEl('h2', { text: 'VaultLint' });
    this.render();
  }
  onClose() { this.contentEl.empty(); }
  render() {
    const { contentEl } = this;
    contentEl.querySelectorAll('.vaultlint-body').forEach((el) => el.remove());
    const body = contentEl.createDiv({ cls: 'vaultlint-body' });
    const { issues, fixes } = this.plugin.report();
    if (issues.length === 0) {
      body.createEl('p', { text: 'No issues found. 🎉' });
      return;
    }
    const list = body.createEl('ul', { cls: 'vaultlint-issues' });
    for (const i of issues) {
      const li = list.createEl('li');
      li.createEl('code', { text: i.path + (i.line ? `:${i.line}` : '') });
      li.createEl('span', { text: ` ${i.message}` });
    }
    const fixesEl = body.createEl('div', { cls: 'vaultlint-fixes' });
    fixesEl.createEl('h3', { text: `Fixes (${fixes.length})` });
    for (const f of fixes) {
      new Setting(fixesEl).setName(f.description).addButton((b) =>
        b.setButtonText('Fix').setCta().onClick(async () => {
          await this.plugin.applyFixById(f.id);
          this.render();
        }),
      );
    }
  }
}

export default class VaultLintPlugin extends Plugin {
  private statusBarEl: HTMLElement | null = null;
  private lastReport: { issues: Issue[]; fixes: Fix[] } = { issues: [], fixes: [] };
  private refreshTimer: number | null = null;

  report() { return this.lastReport; }

  private vaultRoot(): string | null {
    const adapter = this.app.vault.adapter as unknown as { basePath?: string };
    return adapter.basePath ?? null;
  }

  async onload() {
    this.statusBarEl = this.addStatusBarItem();
    this.statusBarEl.addClass('vaultlint-status');
    this.statusBarEl.addEventListener('click', () => new VaultLintModal(this.app, this).open());

    this.addCommand({ id: 'vaultlint-scan', name: 'VaultLint: Scan vault', callback: () => void this.refresh() });
    this.addCommand({ id: 'vaultlint-fix-all', name: 'VaultLint: Apply all fixes', callback: () => void this.fixAll() });

    this.registerEvent(this.app.vault.on('modify', () => this.scheduleRefresh()));
    this.registerEvent(this.app.vault.on('create', () => this.scheduleRefresh()));
    this.registerEvent(this.app.vault.on('delete', () => this.scheduleRefresh()));

    await this.refresh();
  }

  private scheduleRefresh() {
    if (this.refreshTimer !== null) window.clearTimeout(this.refreshTimer);
    this.refreshTimer = window.setTimeout(() => void this.refresh(), 500);
  }

  async refresh() {
    const root = this.vaultRoot();
    if (!root) return;
    try {
      this.lastReport = collectIssues(root);
    } catch (err) {
      console.error('VaultLint scan failed', err);
      return;
    }
    const { issues, fixes } = this.lastReport;
    if (this.statusBarEl) {
      this.statusBarEl.setText(issues.length === 0 ? '✓ VaultLint' : `⚠ ${issues.length} VaultLint`);
      this.statusBarEl.setAttribute('title', issues.length === 0
        ? 'VaultLint: no issues'
        : `VaultLint — ${issues.length} issue(s), ${fixes.length} fix(es):\n` + issues.slice(0, 10).map((i) => `• ${i.path}: ${i.message}`).join('\n'));
    }
  }

  async applyFixById(id: string) {
    const root = this.vaultRoot();
    if (!root) return;
    const fix = this.lastReport.fixes.find((f) => f.id === id);
    if (!fix) return;
    applyFix(root, fix);
    await this.refresh();
  }

  async fixAll() {
    const root = this.vaultRoot();
    if (!root) return;
    const { fixes } = this.report();
    for (const f of fixes) applyFix(root, f);
    new Notice(`VaultLint: applied ${fixes.length} fix(es)`);
    await this.refresh();
  }
}
