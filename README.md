# Cortex Brain

An interactive 3D "second brain" for [Obsidian](https://obsidian.md). Cortex Brain turns your vault into a glowing particle brain: folders become lobes, notes become nodes, and wikilinks become animated synapses. It reads whatever vault it is installed in and stays in sync live. No setup needed.

## Install

### Manual
1. Download `main.js`, `manifest.json` and `styles.css` from the latest release (or build them, see below).
2. Copy them into `<vault>/.obsidian/plugins/cortex-brain/`.
3. In Obsidian, open **Settings → Community plugins**, reload, and enable **Cortex Brain**.

### BRAT
1. Install the **Obsidian42 - BRAT** plugin.
2. Run **BRAT: Add a beta plugin for testing** and enter this repository's GitHub URL.
3. Enable **Cortex Brain** in **Settings → Community plugins**.

### Build from source
```bash
npm install
npm run build   # typechecks, then writes main.js
```

## Use

Open it from the **brain** icon in the left ribbon, or run the command **Open Cortex Brain** from the command palette.

| Input | Action |
|---|---|
| Drag | Rotate the brain (with inertia; it orbits gently when idle) |
| Scroll | Zoom |
| Click a node | Focus it: its direct neighbors are labeled and its links light up |
| Double-click a node | Open the note |
| `T` | Cycle the five color themes (or use the dots in the top bar) |
| `S` | Sync now (or the **SYNC VAULT** button) |

The shortcuts work while the Cortex Brain view is focused.

**Right rail** (toggle with **HIDE / PANEL**): lobe filter pills, a quick filter box, the focused note's summary, a clickable list of linked notes, and an **OPEN NOTE** button.

**Live sync:** creating, editing, renaming or deleting notes updates the brain automatically, with a scan-sweep animation.

## Settings

- **Default theme**: Midgard Frost, Dusk Crossing, Wisteria Moon, Spider Lily, Nixie.
- **Lobe grouping**: top-level folder (default), frontmatter `type`, or primary tag.
- **Excluded folders**: one path per line. Hidden folders (starting with `.`) are always skipped.
- **Open note in**: new tab, split right, or current leaf.

## How notes are read

- Title: frontmatter `title`, else the file name.
- Summary: frontmatter `summary` / `description`, else the first paragraph (about 160 characters).
- Links: resolved wikilinks from Obsidian's metadata cache.
- Lobes are placed in anatomical regions of the brain and notes are spread inside them, from a handful of notes to 1000+. With more than 24 groups, the smallest merge into "Other".

## License

MIT
