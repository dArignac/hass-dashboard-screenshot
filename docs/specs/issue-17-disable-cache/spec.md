# Spec: Disable Browser Caching Option (#17)

## Objective

When using custom panels or frequently updated cards instead of standard Lovelace dashboards, updates to custom panels or components are not reflected in periodic screenshots because Chromium and Home Assistant aggressively cache frontend assets (scripts, styles, templates, and service worker caches). In the Home Assistant web interface, users typically need to clear the browser cache to see panel updates.

This change adds an optional configuration variable `DISABLE_CACHE` (defaulting to `false`) to bypass browser and network caching during screenshot capture. When enabled, the browser ignores cached HTTP responses and prevents stale cached panel assets from lingering across captures.

## Tech Stack

- **Runtime:** Node.js (v20+ LTS / v26)
- **Language:** TypeScript 5+
- **Browser Automation:** Playwright (Chromium headless shell)
- **Configuration & Validation:** Zod
- **Testing:** Vitest
- **Containerization & Deployment:** Docker, Docker Compose

## Commands

- Run unit tests: `pnpm test`
- Run linter / typecheck: `pnpm run lint` (`tsc --noEmit`)
- Build TypeScript: `pnpm run build` (`tsc -p tsconfig.build.json`)

## Project Structure

Files to be created or modified:

- `src/config.ts` (modified: add `disableCache: boolean` to `ConfigSchema`, `ENV_KEY_MAP`, and `loadConfig` with default `false`)
- `src/browser.ts` (modified: configure Playwright context/browser to disable caching when `config.disableCache` is true)
- `tests/config.test.ts` (modified: add unit tests verifying `disableCache` default, truthy/falsy parsing, and env mapping)
- `tests/browser.test.ts` (modified: add unit tests verifying cache disabling behavior in `DashboardBrowser` and context options)
- `README.md` (modified: document `DISABLE_CACHE` in configuration table)
- `.env.example` (modified: add `DISABLE_CACHE=false` with descriptive comments)
- `docker-compose.yml.example` (modified: add `DISABLE_CACHE: "false"` under environment)
- `docs/specs/issue-17-disable-cache/spec.md` (this spec)
- `docs/specs/issue-17-disable-cache/plan.md` (technical approach)
- `docs/specs/issue-17-disable-cache/tasks.md` (vertical slices)

## Repository Architectural Guard

- **Secret Hygiene:** `HA_TOKEN` must never be logged, printed, or leaked in error messages, console logs, or HTTP responses.
- **Browser Lifecycle & Resilience:** `DashboardBrowser` must maintain single-instance reuse across scheduled captures. Any capture failure must trigger `cleanup()` and recover cleanly on the next capture attempt without crashing the service or container.
- **HTTP Contract:** Server endpoints (`/`, `/screenshot.png`, `/health`) remain untouched and continue to serve `Cache-Control: no-cache, no-store, must-revalidate` with `503 Service Unavailable` fallback prior to the first valid screenshot.
- **Scheduler Concurrency:** The `isExecuting` concurrency lock in `scheduler.ts` remains intact, ensuring capture runs never overlap.
- **Graceful Shutdown:** `SIGINT` and `SIGTERM` signals continue to cleanly teardown the scheduler, HTTP server, and browser processes.
- **Testing Requirements:** Vitest unit tests in `tests/*.test.ts` must achieve full coverage of the new configuration option and browser caching logic without any skipped or ignored tests.

## Boundaries

- **Always:**
  - Run `pnpm test`, `pnpm run lint`, and `pnpm run build` after changes.
  - Write unit tests alongside implementation code.
  - Execute exactly one atomic terminal command per tool invocation without command separators or chaining.
  - Preserve backward compatibility: `DISABLE_CACHE` must default to `false`.
- **Ask first:**
  - Adding external npm dependencies.
  - Changing existing environment variable names or default behavior of existing options.
- **Never:**
  - Log or leak `HA_TOKEN`.
  - Let browser errors crash the Node.js process.
  - Use `@ts-ignore`, `@ts-nocheck`, or `.skip` / `.only` on tests.

## Success Criteria

1. `src/config.ts` parses `DISABLE_CACHE` environment variable into `config.disableCache` boolean:
   - Defaults to `false` when omitted or empty.
   - Accepts truthy values (`true`, `1`, `yes`) and falsy values (`false`, `0`, `no`).
2. When `disableCache` is `true`:
   - Browser context routes intercept requests (`context.route('**/*', route => route.continue())`) to bypass Playwright's HTTP cache.
   - Playwright context sets headers (`Cache-Control: no-cache, no-store, must-revalidate`, `Pragma: no-cache`) or disables cache via CDP `Network.setCacheDisabled` where applicable.
   - Chromium launch args include `--disable-http-cache`.
   - Service worker policy disables or blocks service worker caching (`serviceWorkers: 'block'`) to ensure stale custom panels are not served from ServiceWorker / CacheStorage.
3. When `disableCache` is `false` (default):
   - Standard browser caching behavior is retained with zero performance overhead.
4. All unit tests pass (`pnpm test`), typechecks pass (`pnpm run lint`), and build succeeds (`pnpm run build`).
5. Documentation (`README.md`, `.env.example`, `docker-compose.yml.example`) is completely up to date.
