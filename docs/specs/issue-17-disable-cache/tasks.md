# Tasks: Issue #17 - Disable Browser Caching Option

- [x] Task 1: Add `disableCache` Configuration and Unit Tests
  - Description: Add `disableCache` (boolean, default `false`) to `ConfigSchema`, `ENV_KEY_MAP`, and `loadConfig` in `src/config.ts`. Add test cases to `tests/config.test.ts` covering default value (`false`), truthy parsing (`true`, `1`, `yes`), falsy parsing (`false`, `0`, `no`), and invalid values.
  - Acceptance: `config.disableCache` parses correctly according to specifications; all tests in `tests/config.test.ts` pass.
  - Verify: `pnpm test tests/config.test.ts`
  - Files: [src/config.ts, tests/config.test.ts]

- [x] Task 2: Implement Cache Disabling in `DashboardBrowser` and Browser Tests
  - Description: Update `DashboardBrowser` in `src/browser.ts` to disable caching when `config.disableCache` is true: pass `--disable-http-cache` in Chromium launch args, configure `serviceWorkers: 'block'` and `extraHTTPHeaders` on browser context, set pass-through route `context.route('**/*', route => route.continue())`, and initialize CDP `Network.setCacheDisabled`. Add corresponding tests in `tests/browser.test.ts`.
  - Acceptance: When `disableCache` is true, cache disabling mechanisms are initialized; when false, default caching behavior remains. Unit tests pass cleanly.
  - Verify: `pnpm test tests/browser.test.ts`
  - Files: [src/browser.ts, tests/browser.test.ts]

- [x] Task 3: Update Documentation and Example Files
  - Description: Document the `DISABLE_CACHE` environment variable in `README.md`, `.env.example`, and `docker-compose.yml.example` with clear explanation of its purpose for custom panels.
  - Acceptance: All documentation and configuration templates match `src/config.ts`.
  - Verify: Check diff across `README.md`, `.env.example`, `docker-compose.yml.example`.
  - Files: [README.md, .env.example, docker-compose.yml.example]

- [x] Task 4: Full Codebase Verification and Invariant Checks
  - Description: Run full test suite, lint/typecheck, and production TypeScript build to verify zero regressions.
  - Acceptance: `pnpm test`, `pnpm run lint`, and `pnpm run build` all pass with zero errors.
  - Verify: `pnpm test`, `pnpm run lint`, `pnpm run build`
  - Files: [src/config.ts, src/browser.ts, tests/config.test.ts, tests/browser.test.ts, README.md, .env.example, docker-compose.yml.example]
