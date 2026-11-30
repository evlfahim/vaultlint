# Changelog

## 0.1.0

Initial release.

- Core vault parser: scan `.md` files, extract frontmatter, H1, wikilinks/embeds, aliases.
- Link-graph analysis: broken wikilinks (with ranked suggestions), unresolved embeds, orphan notes.
- Frontmatter validation: required fields, per-field types, per-folder schema rules.
- Duplicate title detection: duplicate filenames and duplicate H1s (case/whitespace-insensitive).
- One-click fix engine: insert missing frontmatter, append missing required fields, rename duplicate titles, rewrite broken links to the top suggestion.
- CLI: `vaultlint scan <vault>` with text/JSON/SARIF output and `--fix`; `vaultlint serve` for the web dashboard.
- Local web dashboard: static page + tiny Node server, issues grouped by type with one-click fix buttons.
- Config file support: `.vaultlint.json` with global and per-folder overrides.
- Obsidian plugin wrapper: thin adapter over the shared core with status-bar issue count, hover fixes, and auto-refresh.
