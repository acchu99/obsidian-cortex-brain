# Release

- Version lives in `manifest.json`; keep `package.json` and `versions.json` (`"<plugin version>": "<minAppVersion>"`) in step.
- A release ships exactly three files: `main.js`, `manifest.json`, `styles.css`.
- Git tag equals the manifest version with no `v` prefix (Obsidian and BRAT require this).
- Build with `npm run build` from a clean `npm ci`; verify `main.js` exists and typecheck is clean.
- Manual install target: `<vault>/.obsidian/plugins/cortex-brain/`.
