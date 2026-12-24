<div align="center">

# 🧠 Cortex Brain

### Your Obsidian vault, as a living 3D brain.

Folders become lobes. Notes become glowing neurons. Wikilinks become synapses. Zero setup.

![Obsidian Plugin](https://img.shields.io/badge/Obsidian-Plugin-7C3AED?logo=obsidian&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Zero Dependencies](https://img.shields.io/badge/Runtime_Dependencies-0-brightgreen)
![MIT License](https://img.shields.io/badge/License-MIT-blue)

<img src="docs/screenshots/midgard-frost.png" alt="Cortex Brain in the Midgard Frost theme" width="900">

<sub>Screenshots use dummy demo data.</sub>

</div>

---

## ✨ Why it's cool

- **Zero-Config Auto-Lobes**: install it and go. Your notes are grouped into brain lobes automatically, by top-level folder (default), frontmatter `type`, or primary tag. With more than 24 groups, the smallest merge into "Other".
- **Anatomical Brain-Lobe Mapping**: besides your folder lobes, every note is mapped to a real brain region (Frontal, Parietal, Temporal, Occipital, Cerebellum or Hippocampus) from its folder, `type`, tags and title (for example `Projects` is frontal, `Systems` parietal, `Templates` cerebellum, `Inbox` the deep hippocampus). Notes fill the volume of both hemispheres, from deep interior to the cortex surface, at deterministic positions.
- **Hover-to-Illuminate Lobes**: move over the brain, a node or a lobe pill and the matching anatomical region glows softly while the rest dims, with a small caption naming it, like an interactive 3D brain atlas.
- **Real-Time Vault Sync**: create, edit, rename or delete a note and the brain re-indexes itself after a short debounce, with a scan-sweep animation. You can also sync on demand.
- **3D Particle Brain**: a canvas-rendered particle brain with inertia drag-rotation, zoom, gentle idle orbit, and links that light up around the node you focus. Built to handle a handful of notes up to 1000+.
- **Instant Open-in-Obsidian**: focus a node, hit **OPEN NOTE** (or double-click it) and the real note opens in a new tab, a split, or the current leaf, your choice.
- **Keyboard-First**: `T` cycles themes, `S` syncs, and a quick filter box narrows the brain as you type.
- **Zero runtime dependencies**: plain TypeScript, Obsidian's own APIs, and a canvas. Nothing leaves your machine.

## 🎨 5 Built-In Themes

| | |
|:---:|:---:|
| <img src="docs/screenshots/midgard-frost.png" alt="Midgard Frost" width="440"><br>**Midgard Frost** | <img src="docs/screenshots/dusk-crossing.png" alt="Dusk Crossing" width="440"><br>**Dusk Crossing** |
| <img src="docs/screenshots/wisteria-moon.png" alt="Wisteria Moon" width="440"><br>**Wisteria Moon** | <img src="docs/screenshots/spider-lily.png" alt="Spider Lily" width="440"><br>**Spider Lily** |
| <img src="docs/screenshots/nixie.png" alt="Nixie 1.048596" width="440"><br>**Nixie 1.048596** | |

Switch themes with the dots in the top bar, the `T` key, or **Settings → Cortex Brain**. Your choice is remembered.

## 📖 Design prototype preview

<img src="docs/screenshots/reader.png" alt="Design prototype: reader and sync concept" width="900">

> This image comes from the standalone HTML **design prototype** the plugin's UI was ported from. The plugin itself does not include an in-plugin markdown reader: **OPEN NOTE** opens the note in Obsidian's own editor/reader.

## 📦 Installation

> Cortex Brain is **not yet listed in the Community Plugins directory**. Use one of the methods below.

### Option 1: BRAT (easiest)
1. Install **Obsidian42 - BRAT** from Community plugins.
2. Run **BRAT: Add a beta plugin for testing** and paste this repository's GitHub URL.
3. Enable **Cortex Brain** in **Settings → Community plugins**.

### Option 2: Manual drop-in
1. Get `main.js`, `manifest.json` and `styles.css` (from a release, or build them below).
2. Put them in `<vault>/.obsidian/plugins/cortex-brain/`.
3. In Obsidian, open **Settings → Community plugins**, reload, and enable **Cortex Brain**.

### Option 3: Build from source
```bash
git clone <this-repo-url>
cd obsidian-cortex-brain
npm install
npm run build   # typechecks, then writes main.js
```
Then copy `main.js`, `manifest.json` and `styles.css` into `<vault>/.obsidian/plugins/cortex-brain/`.

## 🚀 Usage

Click the **brain** icon in the left ribbon, or run **Open Cortex Brain** from the command palette.

The right rail (toggle with **HIDE / PANEL**) holds lobe filter pills, a quick filter box, the focused note's summary, a clickable list of linked notes, and the **OPEN NOTE** button.

## ⌨️ Controls & shortcuts

| Input | Action |
|---|---|
| Drag | Rotate the brain (with inertia; it orbits gently when idle) |
| Scroll | Zoom |
| Click a node | Focus it: its neighbors are labeled and its links light up |
| Double-click a node | Open the note |
| `T` | Cycle the five color themes |
| `S` | Sync the vault now (or click **SYNC VAULT**) |
| `Esc` (in the filter box) | Leave the filter box |

`T` and `S` work while the Cortex Brain view is focused, and are ignored while you type in a text field.

## ⚙️ Settings

| Setting | What it does |
|---|---|
| Default theme | Midgard Frost, Dusk Crossing, Wisteria Moon, Spider Lily, or Nixie 1.048596 |
| Lobe grouping | Top-level folder (default), frontmatter `type`, or primary tag |
| Excluded folders | One folder path per line. Hidden folders (starting with `.`) are always skipped |
| Open note in | New tab, split right, or current leaf |

## 🔍 How notes are read

- **Title**: frontmatter `title`, else the file name.
- **Summary**: frontmatter `summary` / `description`, else the first paragraph (about 160 characters).
- **Links**: resolved wikilinks from Obsidian's metadata cache.

## 🤝 Contributing

Issues and pull requests are welcome.

```bash
npm install
npm run dev        # watch build
npm run typecheck  # type check only
npm run build      # production build
```

Keep the plugin generic (no personal paths or vault details), scope all CSS under `.cortex-brain-root`, and clean up every listener, timer and animation frame when the view closes. See `AGENTS.md` and `standards/` for conventions.

## 📄 License

[MIT](LICENSE) © 2026 acchu99
