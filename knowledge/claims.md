# Claims

Things the plugin promises. Each has a way to check it.

| Claim | How to verify |
|---|---|
| Works in any vault with no configuration | Install in a fresh vault, open Cortex Brain; notes, links and lobes appear. |
| No personal or machine-specific data in the plugin | `git grep -nE "/Users/|/home/|~/" -- src manifest.json styles.css` returns nothing. |
| Live sync | Create, edit, rename or delete a note while the view is open; counts update within about a second and the sync sweep plays. |
| Hidden and excluded folders are skipped | Add a folder to "Excluded folders"; its notes disappear. `.obsidian/` and other dot-folders never appear. |
| CSS does not leak | Every selector in `styles.css` starts with `.cortex-brain-root`. |
| Clean teardown | Close the view; no animation frames, observers or timers remain (renderer `destroy()`). |
| Scales | A vault with 1000+ notes stays interactive (sprites cached, edge detail reduced for large graphs). |
| Labels stay decluttered | Only the focused note, its direct neighbors and the hovered node are labeled. |
| Every note belongs to one of 6 anatomical regions | The focused-note badge reads e.g. `PROJECTS · FRONTAL LOBE`. Classification uses whole-token matching (folder, then frontmatter type, tags, title) with a deterministic hash fallback over the four cortical lobes. Lobe filter pills are unchanged. |
| Notes fill the 3D volume, not just the surface | Notes sit at radial depths ~0.25 to 0.92 in both hemispheres (+z and -z); rotate to side, top and 3/4 views and they stay spread. Interior notes may be slightly dimmer but stay visible. |
| Placement is deterministic | The same set of file paths always yields the same positions (seeded by path, fixed relaxation iterations); re-syncing an unchanged vault moves nothing. |
| Hover illuminates anatomical regions | Hover a node, empty space over the brain, or a lobe pill: the region(s) ease up (~220 ms) while others dim, a micro-caption names the region, and leaving restores the balanced glow. Layout is unchanged. |
