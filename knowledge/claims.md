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
