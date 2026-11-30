# VaultLint

> An offline, Obsidian-aware vault linter that maps the whole link graph (broken wikilinks, orphan notes, missing frontmatter, duplicate titles) with one-click fixes, and runs as a CLI, a local web dashboard, or an Obsidian plugin from one shared core.

Task: VaultLint: offline markdown vault linter that finds broken links, orphan notes, missing frontmatter and duplicate titles, with one-click fixes; better than generic linters by understanding Obsidian-style vaults. #productivity #obsidian #web _(idea from Jarvis)_

## Why it is better than what exists
- rvben/obsidian-rumdl: checks style rules but not vault-level structure (links, orphans, titles)
- psenger/obsidian-markdown-lint-mcp-server: stateless per-file linting, no cross-note graph or one-click fixes
- varunyn/wiki-langGraph: heavy LLM pipeline, not a fast offline linter
- mathjax-linter: single-purpose, no vault awareness

## Features
- Wikilink graph analysis: broken links, unresolved embeds, orphan notes (no inbound links)
- Frontmatter validation: required fields, types, and per-folder schema rules
- Duplicate title detection across the vault (by filename and by H1)
- One-click fixes: insert missing frontmatter, rename/alias duplicate titles, add missing backlinks
- Offline-first: pure local scan, no network, no accounts
- CLI with JSON/SARIF output plus a local web dashboard with clickable fixes
- Obsidian plugin wrapper (same core) with status-bar count and hover fixes
- Config file (.vaultlint.toml/json) with per-folder overrides

## Stack
TypeScript + Node (core as a library, CLI via commander, local web dashboard via a tiny static server); zero paid services, fully offline

## Becoming a plugin
Obsidian plugin: the core is a plain TypeScript library with no Obsidian imports, so the plugin wraps it in a thin Obsidian vault-adapter (reads/writes notes, status bar, hover fixes); CLI and web UI reuse the same core

## Steps
- [x] 1. Set up npm project: package.json, tsconfig, vitest, eslint; run `npm test` green on a sample fixture vault
- [x] 2. Implement core vault parser: scan .md files, extract frontmatter, H1, wikilinks/embeds, aliases; unit-test on fixtures
- [x] 3. Implement link-graph analysis: broken wikilinks, unresolved embeds, orphan notes; unit-test with fixture vault
- [ ] 4. Implement frontmatter validation: required fields, types, per-folder schema rules; unit-test
- [ ] 5. Implement duplicate title detection (filename and H1); unit-test
- [ ] 6. Implement fix engine: one-click fixes for missing frontmatter, duplicate titles, broken-link suggestions; unit-test
- [ ] 7. Build CLI: `vaultlint scan <vault>` with text/JSON/SARIF output and `--fix`; verify on fixture vault
- [ ] 8. Build local web dashboard: static page + tiny Node server showing issues grouped by type with one-click fix buttons; verify in browser
- [ ] 9. Add config file support (.vaultlint.json) with per-folder overrides; verify CLI and dashboard respect it
- [ ] 10. Write Obsidian plugin wrapper: thin adapter over the core, status-bar issue count and hover fixes; verify with `npm run build`
- [ ] 11. Write README: install, run CLI/dashboard, how to turn it into an Obsidian plugin, config reference; final `npm test` and `npm run build` green
