# Repo hygiene

- Never commit: `.DS_Store`, `node_modules/`, `main.js`, `*.map`, `*.log`, `.env*`, keys, `data.json`.
- Tracked release files: `manifest.json`, `styles.css`, `versions.json`.
- No machine-specific absolute paths (`/Users/...`, `~/...`), hostnames or usernames in committed files; use paths relative to the repo.
- Work on a feature branch and open a PR once a remote exists; do not push untested builds.
- Use `git mv` for renames so history follows.
- Before committing, scan: `git grep -nE "/Users/|/home/|~/"`.
