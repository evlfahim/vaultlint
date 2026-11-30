# VaultLint

Offline, Obsidian-aware vault linter: map your whole link graph — broken wikilinks, unresolved embeds, orphan notes, missing frontmatter, duplicate titles — with one-click fixes. One shared core powers a CLI, a local web dashboard, and an Obsidian plugin. No network, no accounts, no paid services.

## Why VaultLint?

Generic markdown linters check a single file at a time. VaultLint understands Obsidian-style vaults — the graph of notes, links, and frontmatter — and fixes the structure, not just the style.

| Tool | Vault-level graph | One-click fixes | Offline | CLI + web + plugin |
| --- | --- | --- | --- | --- |
| VaultLint | ✅ links, embeds, orphans, titles, frontmatter | ✅ | ✅ | ✅ |
| obsidian-rumdl | ❌ style rules only | ❌ | ✅ | CLI |
| obsidian-markdown-lint-mcp-server | ❌ per-file | ❌ | ✅ | MCP server |
| wiki-langGraph | ⚠️ heavy LLM pipeline | ❌ | ❌ | pipeline |
| mathjax-linter | ❌ single-purpose | ❌ | ✅ | CLI |

## Features

- **Wikilink graph analysis** — broken `[[wikilinks]]` (with ranked suggestions), unresolved `![[embeds]]`, orphan notes with no inbound links.
- **Frontmatter validation** — required fields, per-field types, and per-folder schema rules.
- **Duplicate title detection** — duplicate filenames across folders and duplicate H1s (case/whitespace-insensitive).
- **One-click fixes** — insert missing frontmatter, append missing required fields, rename duplicate titles, rewrite broken links to the top suggestion.
- **Offline-first** — pure local scan, no network, no accounts.
- **Three front-ends, one core** — CLI (text/JSON/SARIF), local web dashboard with clickable fixes, and an Obsidian plugin with status-bar count and hover fixes.
- **Config file** — `.vaultlint.json` with global and per-folder overrides.

## Install

```sh
npm install
npm run build
```

This builds the core library (`dist/`) and the Obsidian plugin bundle (`plugin/main.js`). The `vaultlint` binary is available via `npm link` or `npx vaultlint` after install.

## Run

### CLI

```sh
vaultlint scan <vault>                 # text report (grouped by kind)
vaultlint scan <vault> --format json   # structured JSON (issues + fixes)
vaultlint scan <vault> --format sarif  # SARIF 2.1.0
vaultlint scan <vault> --fix           # apply one-click fixes in place
vaultlint serve <vault> [--port 4173]  # local web dashboard
```

Exit codes: `0` no issues, `1` issues found, `2` vault not found.

### Web dashboard

```sh
vaultlint serve /path/to/vault --port 4173
```

Open http://localhost:4173 — issues are grouped by type with path:line, and each fix is a one-click button that re-renders the report after applying.

### Obsidian plugin

The plugin is a thin adapter over the shared core (`plugin/main.ts`). To install:

1. Run `npm run build` (or `npm run build:plugin`).
2. Copy `plugin/main.js`, `plugin/manifest.json`, `plugin/styles.css` into your vault's `.obsidian/plugins/vaultlint/` folder.
3. Enable "VaultLint" in Settings → Community plugins.

Features: status-bar issue count with hover tooltip, a modal listing issues with one-click Fix buttons, commands `VaultLint: Scan vault` and `VaultLint: Apply all fixes`, and auto-refresh on vault changes.

## Config (`.vaultlint.json`)

Place a `.vaultlint.json` in the vault root. Both the CLI and the dashboard load it.

```json
{
  "frontmatter": {
    "required": { "title": "string", "created": "date" },
    "types": { "tags": "list", "rating": "number" },
    "folders": [
      {
        "folder": "projects",
        "required": { "status": "string" },
        "types": { "priority": "number" }
      }
    ]
  }
}
```

- `frontmatter.required` — global required fields (`Record<field, type>`).
- `frontmatter.types` — global type constraints for optional fields.
- `frontmatter.folders[]` — per-folder rules; `folder` is a posix prefix (e.g. `projects` matches `projects/` and `projects/deep/`). Folder rules are merged on top of global rules.
- Field types: `string`, `number`, `boolean`, `date`, `list`, `any`.

## What it checks

- **Broken wikilinks** — `[[target]]` that resolves to nothing (with ranked suggestions).
- **Unresolved embeds** — `![[target]]` that resolves to nothing.
- **Orphan notes** — notes with no inbound links.
- **Frontmatter** — missing frontmatter, YAML errors, missing required fields, wrong types (global + per-folder).
- **Duplicate titles** — duplicate filenames across folders and duplicate H1s (case/whitespace-insensitive).

## One-click fixes

- Insert missing frontmatter (with title).
- Append missing required fields to existing frontmatter.
- Rename duplicate H1s (folder suffix) and duplicate filenames (`<name>-<folder>.md`).
- Rewrite broken links to the top suggestion.

## Tests

```sh
npm test          # vitest
npm run lint      # eslint
npm run build     # tsc + esbuild plugin bundle
```

## License

MIT
