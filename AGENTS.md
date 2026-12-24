# AGENTS.md - workspace map

Home for the Cortex Brain Obsidian plugin (`cortex-brain`). Read this first.

| Path | What it is |
|---|---|
| `src/` | Plugin source (TypeScript). `main.ts` is the entry; see the module table below. |
| `manifest.json`, `versions.json`, `styles.css` | Obsidian release files. Tracked, shipped with every release. |
| `package.json`, `tsconfig.json`, `esbuild.config.mjs` | Build setup. `npm run build` writes `main.js` (untracked). |
| `standards/` | Conventions: plugin development, release, repo hygiene. |
| `knowledge/` | Design context and the claims the UI must keep true. Start at `knowledge/CONTEXT.md`. |
| `jobs/` | Repeatable workflows (e.g. cut a release). Start at `jobs/CONTEXT.md`; copy `jobs/_template/` for a new job. |
| `.agent/` | Tool plumbing: `skills/`, `prompts/`, `config/` (currently empty placeholders). |
| `README.md` | User-facing docs: install and usage. |

## Source modules
| File | Role |
|---|---|
| `src/main.ts` | Plugin entry: view, ribbon icon, command, settings. |
| `src/view.ts` | `ItemView` with the frozen layout (top bar, collapsible right rail), live auto-sync. |
| `src/brain-renderer.ts` | Canvas 3D particle brain, input, labels, theme tween, sync sweep. |
| `src/brain-geometry.ts` | Brain silhouette, volume depth, anatomical regions (`regionAt`, classifier), volumetric placement, seeded RNG. |
| `src/vault-indexer.ts` | Reads the vault (`app.vault`, `app.metadataCache`), builds notes, links, lobes and 3D positions. |
| `src/themes.ts` | The 5 themes and the lobe color palette. |
| `src/settings.ts`, `src/types.ts` | Settings tab and shared types. |

## Rules of thumb
- The plugin is generic: no vault paths, usernames or personal details in `src/`, `manifest.json` or `styles.css`.
- All CSS is scoped under `.cortex-brain-root`. Nothing may leak into Obsidian's own UI.
- The UI layout is frozen (slim top bar, one slim collapsible right rail, brain ~90% of the area, decluttered labels). Change visuals only with a deliberate decision recorded in `knowledge/claims.md`.
- Every listener, observer, timer and animation frame is cleaned up when the view closes.
- `main.js` and `node_modules/` are never committed.
- Run npm with a scratch cache if the user's global one must stay untouched: `npm install --cache <tmp dir>`.
