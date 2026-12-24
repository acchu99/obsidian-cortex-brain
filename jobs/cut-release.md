# Job: cut a release

## Goal
Produce the three release files for a new version of the plugin.

## Inputs
- The new version number (semver)

## Steps
1. Update `version` in `manifest.json` and `package.json`; add `"<version>": "<minAppVersion>"` to `versions.json`.
2. `npm ci && npm run build`; confirm `main.js` exists and typecheck is clean.
3. Scan: `git grep -nE "/Users/|/home/|~/"`.
4. Commit, then tag with the bare version (no `v`).
5. Attach `main.js`, `manifest.json`, `styles.css` to the release.

## Outputs
- Updated version files, a tag, and the three release assets
