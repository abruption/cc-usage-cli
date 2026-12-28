# AGENTS.md

## Development

- Read [README.md](README.md) for CLI output, credential loading, fallback behavior and release workflow.
- Use a supported patched Node.js line (22, 24 or 26 per package.json). Run `npm ci`, `npm run lint`, `npm run check`, `npm test` and `npm run test:pack`.
- Keep lockfiles and package behavior consistent; use isolated fixtures and mock responses. Follow the CI and Release Please workflow; publishing requires separate authorization.

## Code Review Rules

- Never expose OAuth credentials or private headers through logs, raw output, fixtures, cache or package artifacts. Preserve restrictive local credential/cache handling.
- Preserve the 5-hour/7-day usage semantics, actual zero versus unavailable/null, positive reset timestamps and JSON/exit-code contract.
- Keep cache expiry, --fresh, --raw and watch behavior consistent. Bound fallback and retry requests; distinguish unavailable headers or data from successful measurements.
- Preserve platform behavior, package entry points and dependencies; tests must not probe a real subscription.

Verify the latest PR HEAD's required checks and applicable reviews before merging.
