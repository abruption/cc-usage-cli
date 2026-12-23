# cc-usage-cli

Real-time Claude Code subscription rate-limit dashboard.

Reads your local OAuth credentials, sends a minimal Haiku probe (free — included in your subscription), and displays your current 5-hour and 7-day utilization from the response headers.

```
╔══════════════════════════════════════════╗
║  Claude Code Rate Limits                 ║
╠══════════════════════════════════════════╣
║  5-Hour   ████████████░░░░░░░░  67%     ║
║  7-Day    ██████████░░░░░░░░░░  51%     ║
║                                          ║
║  Status: ● allowed                       ║
║  Tier: claude_max_20x                    ║
║  5h resets: 2h 13m                       ║
║  7d resets: 3d 2h                        ║
║  Fallback: available (50%)               ║
╚══════════════════════════════════════════╝
  Haiku probe · free (included in subscription)
```

## Install

Use **Node.js 22.24.0+ within 22.x**, **24.24.0+ within 24.x**, or
**26.15.1+ within 26.x**. Use the latest security patch in your chosen line.

```bash
npm install -g cc-usage-cli
```

Or run directly:

```bash
npx cc-usage-cli
```

## Usage

```bash
cc-usage-cli                # Dashboard (cached up to 60s)
cc-usage-cli --json         # Machine-readable JSON
cc-usage-cli --raw          # Raw API response headers
cc-usage-cli --watch [sec]  # Poll every N seconds (default: 60)
cc-usage-cli --fresh        # Skip cache, always probe
cc-usage-cli --version
cc-usage-cli --help
```

`--raw` reuses cached API headers. With a cached statusline result and valid
credentials, it retries the API immediately. If headers are unavailable, a
one-shot run writes a diagnostic to stderr, leaves stdout empty, and exits
with code 1. A fresh fallback can still cache usage for the dashboard and
`--json`.

With `--watch --raw`, the CLI reports the error and retries on the next poll.
It skips a repeat statusline capture only while the fallback cache is valid
(up to 60 seconds). `--fresh` bypasses the cache.

## How it works

1. Reads `~/.claude/.credentials.json` (created by Claude Code on login)
2. Sends a minimal API request (Haiku 4.5, `max_tokens: 1`)
3. Extracts `anthropic-ratelimit-unified-*` headers from the response
4. Displays 5-hour and 7-day utilization, reset times, and status

Results are cached for 60 seconds at `~/.cache/cc-usage-cli/`.

## Missing usage data

The dashboard shows `unavailable` for a missing usage reading or reset time.
Each window can report one without the other. A measured zero still shows
`0%`.

When reading `--json`, check `utilization === null` before calculating remaining
capacity. The `fiveHour` and `sevenDay` objects keep their existing keys.
Missing or invalid `utilization` and `reset` values now use `null`, as do missing
top-level `reset` and `fallbackPercentage` values. Reset times are positive Unix
timestamps in seconds. A missing window status is `unknown`.

The API supplies the overall `status` directly. The statusline fallback reports
`limited` when either window reaches its limit, `allowed` when both readings
are below their limits, and `unknown` otherwise. It sets `representativeClaim`
to an empty string if neither window has usage data. Its top-level `reset`
mirrors the 5-hour reset.

## Platform support

| OS | Credentials path | Tested |
|---|---|---|
| macOS | `~/.claude/.credentials.json` | ✅ |
| Linux | `~/.claude/.credentials.json` | ✅ |
| Windows | `%USERPROFILE%\.claude\.credentials.json` | ✅ |

## How is this different?

| | cc-usage-cli | ccquota / claude-quota | ccusage |
|---|---|---|---|
| **What** | Current rate limits (live) | Current limits (scraped) | Historical usage (post-hoc) |
| **Method** | API probe (response headers) | tmux → `/usage` scrape | Local JSONL analysis |
| **Speed** | < 1 second | 5–10 seconds | Instant (local files) |
| **Windows** | ✅ | ❌ (needs tmux) | ✅ |
| **Cost** | Free (included in subscription) | Free | Free |
| **Structured** | JSON headers | ANSI text parse | Structured |

**cc-usage-cli** and **ccusage** are complementary: ccusage tells you *how much you've used* (past), cc-usage-cli tells you *how much is left* (present).

## Requirements

- Node.js 22.24.0+ (22.x), 24.24.0+ (24.x), or 26.15.1+ (26.x)
- Active Claude Code subscription (Pro, Max, or Team)
- Claude Code must have been run at least once (to generate credentials)

## Token expiry

The OAuth access token expires after ~1 hour. Claude Code automatically refreshes it when running. If the primary API probe fails (expired token, auth error), cc-usage-cli automatically falls back to a statusline-capture method via `claude -p` which also refreshes the token. Both methods are free (included in your Claude Code subscription) and require no manual intervention.

## License

MIT


## Runtime and dependency security

The supported Node.js versions include the [December 2026 security fixes](https://nodejs.org/en/blog/vulnerability/december-2026-security-releases)
and the [Node.js 26.15.1 update](https://nodejs.org/en/blog/vulnerability/december-2026-json-parse-vulnerability).
Node 18 and 20 are retired from this project's support and CI because they are
end-of-life upstream; users on those lines must upgrade before updating this CLI.
`engines` documents support and can produce npm warnings; it does not update or
enforce the security of an already installed runtime.

GitHub Actions tests all three supported minimums on Linux and Node 24.24.0 on
Windows, including installation and help/version checks of the packed CLI using
an empty temporary home. macOS is validated separately on a maintainer's Mac,
using Node 24.24.0 and the same locked dependencies and checks (`npm ci`,
`npm run check`, `npm test`, and `npm run test:pack`) on the exact candidate.
Record the actual macOS test result separately; Linux/Windows CI success does
not establish macOS success. Update these minimums when upstream security fixes
require it, and keep local runtimes on the latest supported patch.

`brace-expansion` is a development-only lint dependency; the lockfile uses 5.1.6
to address CVE-2026-102276, CVE-2026-102278 and CVE-2026-102277. The published CLI
has no runtime npm dependencies. Run `npm audit` and `npm audit --omit=dev`
separately to distinguish tooling findings from production dependencies. A clean
audit does not prove that every runtime vulnerability is unreachable or that an
installed Node.js binary is patched.

## GitHub Actions permissions

Keep the repository workflow token read-only by default. Enable **Allow GitHub
Actions to create and approve pull requests** for Release Please to manage its
release PR. CI uses read-only contents access. The release job can write contents
and pull requests. Only the publishing job requests an npm OIDC token.
Configure npm trusted publishing for the existing `release-please.yml` workflow.

Some required check names still contain an earlier Node.js version. The CI
matrix keeps those names in `check_label` until the branch rules can change
together. The `node` value selects the runtime, and each test job
checks the installed version before installing dependencies.

To retry publishing, dispatch the Release workflow from the main branch after
checking the package version at that commit.
