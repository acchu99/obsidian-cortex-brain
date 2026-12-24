# jobs/ catalog

Repeatable workflows. Each job lives in its own folder or file (copy `_template/`).

| Job | What | Network | Writes |
|---|---|---|---|
| [Cut a release](cut-release.md) | Bump version, build, collect release files | no | `manifest.json`, `versions.json`, `package.json` |
