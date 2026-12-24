# Plugin development

- Generic by construction: read the vault only through `app.vault` and `app.metadataCache`. No hard-coded vault paths, folder names, usernames or personal details in `src/`, `manifest.json` or `styles.css`.
- Obsidian API only; no runtime dependencies besides `obsidian` (a dev dependency, marked external in the bundle).
- Styling: every selector lives under `.cortex-brain-root`. Theme values are CSS variables set on that element, never on `document`.
- DOM: build with `createEl` / `createDiv`; no `innerHTML` with user content (note titles are untrusted).
- Lifecycle: register events with `registerEvent` / `registerDomEvent` / `registerInterval`; cancel animation frames, observers and timers in `onClose`.
- Settings: persisted through `loadData` / `saveData`; always merge over defaults so older `data.json` files keep working.
- Performance: the renderer must stay smooth from 5 to 1000+ notes (cached sprites, no per-note gradient allocation per frame).
- Hidden folders (path segments starting with `.`) and user-excluded folders are never indexed.
- Types: `npm run typecheck` must report 0 errors before a commit.
