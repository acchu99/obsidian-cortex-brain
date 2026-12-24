# knowledge/

Design context for Cortex Brain.

| File | What |
|---|---|
| [claims.md](claims.md) | What the plugin promises and how each claim is verified |

## Background
- Cortex Brain renders any Obsidian vault as an interactive 3D particle brain. Folders (or types, or tags) become lobes; notes become glowing nodes; wikilinks become synapses.
- The visual design comes from a frozen single-file proof of concept. Its look, five themes and 3D renderer were ported as-is; only the data source changed (live vault instead of sample notes).
- Frozen UI: slim top bar, one slim collapsible right glass rail, brain filling ~90% of the area, labels only for the focused note, its direct neighbors and the hovered node.

## Lobe layout
Lobes are sorted by note count and assigned to anatomical regions (frontal, temporal, parietal, occipital, cerebellum, ...). Notes are placed inside their region with best-candidate sampling so they spread rather than clump. Lobes are capped at 24; the smallest merge into "Other".
