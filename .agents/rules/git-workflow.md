# Git workflow

- One branch per milestone: `m<number>-<short-name>` (for example `m3-auth-and-lock`).
- Conventional commits: `feat(capture): add voice recorder`, `fix(calendar): ...`, `chore: ...`, `docs: ...`, `test: ...`, `refactor: ...`.
- Small commits: one task, one commit when possible.
- Never commit secrets, `.env`, keystores or `google-services.json` with private data. Check `git status` before every commit.
- Do not rewrite history or force-push unless the developer asks.
- Before starting work, check `git status`. If there are uncommitted changes you did not make, stop and ask.
