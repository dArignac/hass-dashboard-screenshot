# Plan: Disable Browser Caching Option (#17)

## Technical Approach

### 1. Component Dependency Graph

```
┌─────────────────────────────────┐
│     src/config.ts               │
│  - ConfigSchema: disableCache   │
│  - booleanFalsePreprocessor     │
│  - ENV_KEY_MAP: DISABLE_CACHE   │
└────────────────┬────────────────┘
                 │
                 ▼
┌─────────────────────────────────┐
│     src/browser.ts              │
│  - Chromium launch args         │
│  - BrowserContext options       │
│  - Route / CDP cache bypass     │
└────────────────┬────────────────┘
                 │
                 ▼
┌─────────────────────────────────┐
│     tests/ & docs/              │
│  - tests/config.test.ts         │
│  - tests/browser.test.ts        │
│  - README.md, .env.example,     │
│    docker-compose.yml.example   │
└─────────────────────────────────┘
```

### 2. Implementation Order

#### Step 1: Configuration Extension (`src/config.ts`)
- Generalize `booleanPreprocessor` to support different defaults (or introduce `booleanFalsePreprocessor` using `z.preprocess`).
- Add `disableCache: boolean` to `ConfigSchema` with a default of `false`.
- Map `disableCache` to environment variable `DISABLE_CACHE` in `ENV_KEY_MAP` and `loadConfig`.
- Write comprehensive unit tests in `tests/config.test.ts` verifying default `false`, explicit `true`/`false`, numeric `1`/`0`, and string aliases `yes`/`no`.

#### Step 2: Browser Engine Integration (`src/browser.ts`)
- When `this.config.disableCache` is enabled:
  1. **Launch Flags:** Append `--disable-http-cache` to Chromium's launch arguments.
  2. **Context Configuration:** In `newContext`, set `serviceWorkers: this.config.disableCache ? 'block' : 'allow'` and configure `extraHTTPHeaders` with `Cache-Control: no-cache, no-store, must-revalidate` and `Pragma: no-cache`.
  3. **Network Routing & CDP:** Register a pass-through route `context.route('**/*', (route) => route.continue())` which instructs Playwright to bypass disk/memory cache on all HTTP requests, and optionally activate CDP `Network.setCacheDisabled` for Chromium.
- When `this.config.disableCache` is `false`:
  - Retain existing behavior without extra routing or blocking overhead.
- Ensure error handling during navigation and capture continues to trigger `cleanup()` without crashing the process.

#### Step 3: Browser Unit Tests (`tests/browser.test.ts`)
- Add unit tests verifying `DashboardBrowser` correctly passes cache-disabling options when configured.
- Verify that standard behavior is preserved when `disableCache` is false.

#### Step 4: Documentation & Environment Sync
- Update `README.md` configuration table with `DISABLE_CACHE`.
- Update `.env.example` with `DISABLE_CACHE=false` and comments explaining its use case for custom panels.
- Update `docker-compose.yml.example` with `DISABLE_CACHE: "false"`.

---

### 3. Risks & Mitigations

| Risk | Mitigation |
|---|---|
| In Home Assistant, custom panels rely on WebSockets or local scripts that might fail if service workers are blocked. | Service workers are only blocked when `DISABLE_CACHE=true`, which is opt-in (default `false`). Home Assistant Lovelace and custom panels do not strictly require Service Workers for rendering snapshots. |
| Pass-through route interception (`context.route`) may introduce minor latency. | Since captures run periodically in the background (default every 60s), slight sub-second request routing overhead has zero impact on user-facing image delivery. |
| Inadvertent regression in existing tests or config parsing. | Run full test suite (`pnpm test`), lint (`pnpm run lint`), and compilation (`pnpm run build`) after each slice. |

---

### 4. Verification Checkpoints

- **Checkpoint 1 (Config):** `pnpm test tests/config.test.ts` passes with 100% assertions green on `DISABLE_CACHE`.
- **Checkpoint 2 (Browser):** `pnpm test tests/browser.test.ts` passes with cache-disabling logic validated.
- **Checkpoint 3 (Full Suite):** `pnpm test`, `pnpm run lint`, and `pnpm run build` pass with zero warnings or errors.
- **Checkpoint 4 (Docs & Config Sync):** `README.md`, `.env.example`, and `docker-compose.yml.example` reflect the new variable accurately.
