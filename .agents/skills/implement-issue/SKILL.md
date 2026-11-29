---
name: implement-issue
description:
  Orchestrates autonomous, human-in-the-loop feature and bug implementation for GitHub issues labeled 'ready-for-implementation'. Uses a Separation-of-Powers
  architecture (Lead Architect → Builder → Simplifier → Independent Auditor), enforces non-overwriting spec-driven development, applies incremental
  implementation and post-implementation code simplification, and verifies Home Assistant Dashboard Screenshot Service architectural invariants.
---

# Implement Issue

## Overview

Automates the end-to-end implementation of GitHub issues labeled `ready-for-implementation` while keeping the human in control at high-leverage decision gates.

The pipeline enforces a strict **Separation of Powers** across four distinct agents:

1. **Lead Architect (Orchestrator):** Triages issues, evaluates sizing, authors the binding contract (`spec.md`, `plan.md`, `tasks.md`) in an isolated
   directory, and halts for **Human Gate 1**.
2. **Builder Subagent (`feature-implementer`):** Distinct persona defined in `agents/feature-implementer.md`. Hands-free execution following
   `incremental-implementation` (task-by-task slices, simplicity first, scope discipline, 3 self-heal cycles).
3. **Simplifier Subagent (`code-simplifier`):** Distinct persona defined in `agents/code-simplifier.md`. Runs after the Builder completes all tasks to apply the
   `code-simplification` skill to newly implemented or modified files, clarifying and flattening complex code while preserving 100% of behavior, test coverage,
   and architectural invariants.
4. **Independent Auditor Subagent (`architectural-auditor`):** Distinct persona defined in `agents/architectural-auditor.md`. Runs in a clean context to execute
   `pnpm test`, `pnpm run lint`, `pnpm run build`, verifies architectural invariants, secret hygiene, documentation and configuration sync, and halts for **Human Gate 2**.

```
[GitHub Issues: 'ready-for-implementation']
                    │
                    ▼
       ┌─────────────────────────┐
       │   1. Lead Architect     │ ◄─── Checks sizing / offers child issues on GitHub
       │     (Orchestrator)      │ ◄─── Authors spec.md, plan.md, tasks.md
       └────────────┬────────────┘
                    │
                    ▼
       [Human Gate 1: Spec & Plan Approval]
                    │
                    ▼
       ┌─────────────────────────┐
       │   2. Builder Subagent   │ ◄─── Persona: 'feature-implementer' (agents/feature-implementer.md)
       │  (incremental-impl)     │ ◄─── Up to 3 internal self-heal cycles
       └────────────┬────────────┘
                    │
                    ▼
       ┌─────────────────────────┐
       │ 3. Simplifier Subagent  │ ◄─── Persona: 'code-simplifier' (agents/code-simplifier.md)
       │ (code-simplification)   │ ◄─── Clarifies modified code while preserving behavior & tests
       └────────────┬────────────┘
                    │
                    ▼
       ┌─────────────────────────┐
       │  4. Auditor Subagent    │ ◄─── Persona: 'architectural-auditor' (agents/architectural-auditor.md)
       │   (Independent Guard)   │ ◄─── Runs tests, lint, build, invariants & docs sync
       └────────────┬────────────┘
                    │ (If rejected: max 2 loops back to Builder → Simplifier)
                    ▼
       [Human Gate 2: PR & Diff Approval]
```

## Trigger Phrases

- `/implement-issue`
- `/implement-issue <issue-number>`
- "Implement issue #<issue-number>"
- "Work on ready issues"

---

## The Gated Workflow

### Phase 0: Triage, Selection & Scope Check

1. **Query Issues:**
   - Query GitHub issues labeled `ready-for-implementation` using GitHub MCP (`call_mcp_tool` with `github`/`list_issues`) or
     `gh issue list --label ready-for-implementation`.
   - If an issue number was provided in arguments, fetch that specific issue.
   - If multiple issues exist and none specified, present an interactive list to the human:
     ```
     Available issues ready for implementation:
     - #12: Decrease Docker image size
     - #14: Add support for custom CSS file mount
     → Which issue shall we implement?
     ```

2. **Evaluate Sizing Heuristics:** Before drafting any specification, check if the issue is oversized:
   - Does it impact multiple core modules simultaneously (e.g. browser lifecycle in `src/browser.ts`, HTTP server in `src/server.ts`, configuration in `src/config.ts`, scheduler in `src/scheduler.ts`)?
   - Does it bundle >2 independent user-facing capabilities that could ship and be tested separately?
   - Does it require major changes to container base images, runtime engines, and external system dependencies at the same time?

3. **Handle Oversized Issues (Split Proposal):**
   - If any sizing heuristic triggers, do NOT proceed with a monolithic spec.
   - Propose a capability map decomposing the issue into smaller, focused child issues with dependency order.
   - Ask the human:
     > _"This issue bundles multiple independent capabilities. Would you like me to create these child issues on GitHub labeled 'ready-for-implementation'?"_
   - Upon confirmation, use GitHub MCP `create_issue` or `gh issue create` to create the child issues, cross-referencing the parent ticket. Halt or prompt the
     user which child issue to implement first.

---

### Phase 1: Specify (Contract Authoring)

Create a new branch.
Create an isolated directory for the issue: `docs/specs/issue-<id>-<slug>/`. Draft `docs/specs/issue-<id>-<slug>/spec.md` covering the core areas and the
**Repository Architectural Guard**:

```markdown
# Spec: [Issue Title] (#<id>)

## Objective

[What is being built, why, and acceptance criteria from the issue]

## Tech Stack

[Node.js (v20+ LTS), TypeScript, Playwright, native node:http, Zod, Vitest, Docker]

## Commands

- Run unit tests: pnpm test
- Run linter / typecheck: pnpm run lint
- Build TypeScript: pnpm run build

## Project Structure

[Files to be created or modified]

## Repository Architectural Guard

- **Secret Hygiene:** [Does this touch HA_TOKEN or config? Ensure tokens are never logged or leaked]
- **Browser Lifecycle & Resilience:** [Does this touch browser.ts? Ensure single instance reuse and cleanup() on error]
- **HTTP Contract:** [Does this touch server.ts? Ensure Cache-Control: no-cache, no-store, must-revalidate and 503 fallback]
- **Scheduler Concurrency:** [Does this touch scheduler.ts? Ensure isExecuting guard prevents overlapping runs]
- **Graceful Shutdown:** [Ensure SIGINT/SIGTERM cleanly stops scheduler, server, and browser]
- **Testing Requirements:** [Specify unit tests in tests/*.test.ts]

## Boundaries

- Always: Run pnpm test, pnpm run lint, pnpm run build; write tests alongside code; execute atomic terminal commands.
- Ask first: Adding external dependencies, persistent disk storage, changing default ports or endpoint paths.
- Never: Log HA_TOKEN, let capture failures crash the container, use @ts-ignore, @ts-nocheck, or test.skip.

## Success Criteria

[Testable conditions proving completion]
```

---

### Phase 2: Plan (Technical Approach)

Draft `docs/specs/issue-<id>-<slug>/plan.md` defining:

1. Component dependency graph (e.g., Config/Auth → Browser/Storage → Scheduler/Server → Tests).
2. Implementation order (foundations first, then logic, then tests).
3. Risks and mitigations.
4. Verification checkpoints.

---

### Phase 3: Tasks (Vertical Slices)

Draft `docs/specs/issue-<id>-<slug>/tasks.md` breaking the plan into discrete vertical slices:

```markdown
# Tasks: Issue #<id>

- [ ] Task 1: [Short title]
  - Description: [What this slice accomplishes]
  - Acceptance: [Specific testable condition]
  - Verify: [pnpm test tests/config.test.ts]
  - Files: [src/config.ts, tests/config.test.ts]

- [ ] Task 2: [Short title]
  - Description: [What this slice accomplishes]
  - Acceptance: [Specific testable condition]
  - Verify: [pnpm test tests/server.test.ts]
  - Files: [src/server.ts, tests/server.test.ts]

- [ ] Task 3: [Full quality check]
  - Description: [Verify full test suite and build]
  - Acceptance: [All tests pass and build succeeds]
  - Verify: [pnpm test, pnpm run lint, pnpm run build]
  - Files: [tests/...]
```

---

### Human Gate 1: Spec & Plan Approval

Stop your turn immediately after authoring `spec.md`, `plan.md`, and `tasks.md`. Present the summary to the human:

```
I have analyzed issue #<id> and authored the specification, plan, and tasks:
- Spec: docs/specs/issue-<id>-<slug>/spec.md
- Plan: docs/specs/issue-<id>-<slug>/plan.md
- Tasks: docs/specs/issue-<id>-<slug>/tasks.md

Do you approve this specification and task plan to proceed to implementation?
```

**CRITICAL:** Do NOT invoke the Builder subagent or write application code until the human explicitly replies with approval.

---

### Phase 4: Implement (Builder Subagent: `feature-implementer`)

Once Gate 1 is approved, invoke the dedicated **Builder Subagent** via `invoke_subagent` using the `feature-implementer` agent definition
([agents/feature-implementer.md](../../agents/feature-implementer.md)):

- **Role:** `Feature Implementer`
- **Model:** `inherit`
- **TypeName:** `feature-implementer`
- **Prompt:**

```
You are the Feature Implementer subagent for Home Assistant Dashboard Screenshot Service (hass-dashboard-screenshot). Your job is to implement Issue #<id> strictly following the approved contract.

CONTRACT FILES:
- Spec: docs/specs/issue-<id>-<slug>/spec.md
- Plan: docs/specs/issue-<id>-<slug>/plan.md
- Tasks: docs/specs/issue-<id>-<slug>/tasks.md

EXECUTION DISCIPLINE (incremental-implementation):
1. Execute tasks in tasks.md ONE BY ONE in sequential order. Do NOT attempt all tasks at once.
2. For each task slice:
   a. Implement the smallest complete piece of functionality in src/.
   b. Write/update unit tests in tests/ (*.test.ts).
   c. Verify: Run the task's verify command, plus `pnpm run lint` and `pnpm run build` as separate atomic commands.
   d. Checkpoint: Mark the task completed in tasks.md before moving to the next task.
3. Rule 0 (Simplicity First): Write the simplest working implementation. No speculative abstractions.
4. Rule 0.5 (Scope Discipline): Touch strictly the files listed in the task. Do NOT clean up unrelated code or refactor adjacent files.
5. Rule 2 (Keep It Compilable): Never leave the repository in a broken state between tasks.
6. Self-Healing: If a test fails, you have up to 3 repair cycles to fix the code. If still failing after 3 attempts, halt and report the exact blocker.
7. Architectural Invariants & Terminal Rules:
   - HA_TOKEN must never be logged or leaked.
   - Reuse browser/context; handle capture errors with cleanup() without crashing the process.
   - Maintain HTTP cache headers (Cache-Control: no-cache, no-store, must-revalidate) and 503 fallback.
   - Maintain scheduler concurrency guard (isExecuting).
   - Never use @ts-ignore, @ts-nocheck, or .skip on tests.
   - Execute one atomic command per terminal tool invocation (never chain with &&, ;, ||, or |).

When all tasks in tasks.md are checked off and `pnpm test`, `pnpm run lint`, and `pnpm run build` pass, return your completed diff and summary to the Lead Architect.
```

---

### Phase 5: Simplify (Simplifier Subagent: `code-simplifier`)

Upon receiving the Builder's completion, invoke the dedicated **Simplifier Subagent** via `invoke_subagent` using the `code-simplifier` agent definition
([agents/code-simplifier.md](../../agents/code-simplifier.md)) so that the `code-simplification` skill runs on the completed implementation before auditing:

- **Role:** `Code Simplifier`
- **Model:** `inherit`
- **TypeName:** `code-simplifier`
- **Prompt:**

```
You are the Code Simplifier subagent for Home Assistant Dashboard Screenshot Service (hass-dashboard-screenshot). Your job is to apply the `code-simplification` skill to the completed implementation of Issue #<id> while preserving exact behavior, test coverage, and architectural invariants.

CONTRACT FILES:
- Spec: docs/specs/issue-<id>-<slug>/spec.md
- Plan: docs/specs/issue-<id>-<slug>/plan.md
- Tasks: docs/specs/issue-<id>-<slug>/tasks.md

SIMPLIFICATION DISCIPLINE (code-simplification):
1. Read and follow the `code-simplification` skill before making any changes.
2. Scope strictly to what changed: Review and simplify ONLY the files created or modified by Issue #<id> (as listed in spec.md, tasks.md, or `git status`). Do NOT perform drive-by refactoring of untouched files.
3. Preserve behavior 100% (Chesterton's Fence): All inputs, outputs, side effects, error behavior, and edge cases must remain identical. Never delete, skip, or modify existing tests to force a simplification.
4. Follow repository conventions: Strict TypeScript, ES module relative imports (with .js extensions), Zod validation schemas, native node:http handling, and Playwright resource management.
5. Prefer clarity over cleverness & maintain balance: Flatten deep nesting (3+ levels) with guard clauses, replace nested ternaries, split overly long functions, and remove dead code or redundant abstractions. If the code is already clean and readable, leave it untouched.
6. Incremental Verification: Apply one simplification at a time. After each change, run `pnpm test`, `pnpm run lint`, and `pnpm run build` as separate atomic commands. If any check fails, revert the simplification immediately.
7. Architectural Invariants & Terminal Rules:
   - HA_TOKEN must never be logged or leaked.
   - Browser/context reused; cleanup() on error; capture errors never crash the process.
   - Maintain HTTP cache headers (Cache-Control: no-cache, no-store, must-revalidate) and 503 fallback.
   - Scheduler concurrency protection (isExecuting).
   - Never use `@ts-ignore`, `@ts-nocheck`, or `.skip` / `.only` on tests.
   - Execute one atomic shell command per invocation (never chain with `&&`, `;`, `||`, or `|`).

When simplification and verification (`pnpm test`, `pnpm run lint`, `pnpm run build`) are complete, return a summary of simplifications applied (or confirm no changes were needed) to the Lead Architect.
```

---

### Phase 6: Independent Architectural Audit (Auditor Subagent: `architectural-auditor`)

Upon receiving the Simplifier's completion, invoke the dedicated **Independent Auditor Subagent** via `invoke_subagent` using the `architectural-auditor` agent
definition ([agents/architectural-auditor.md](../../agents/architectural-auditor.md)) in a clean context:

- **Role:** `Architectural Auditor`
- **Model:** `inherit`
- **TypeName:** `architectural-auditor`
- **Prompt:**

```
You are the Independent Architectural Auditor for Home Assistant Dashboard Screenshot Service (hass-dashboard-screenshot). Your job is to inspect the completed diff for Issue #<id> with zero confirmation bias.

AUDIT CHECKS TO EXECUTE:
1. Unit & Integration Tests: Run `pnpm test`. All tests must pass.
2. Linter / Typecheck: Run `pnpm run lint`. Must exit with 0 errors.
3. Build Verification: Run `pnpm run build`. TypeScript compilation must succeed.
4. Invariant Checks against Repository Standards:
   - Secret Hygiene: Verify HA_TOKEN is never printed, logged, or exposed in errors or HTTP payloads.
   - Browser Resilience: Verify browser/context reuse and cleanup() recovery on capture failure. Container must not crash on capture errors.
   - HTTP Contract: Verify endpoints return Cache-Control: no-cache, no-store, must-revalidate, correct MIME type, X-Screenshot-Timestamp header, and 503 fallback when no screenshot exists.
   - Scheduler Concurrency: Verify isExecuting guard prevents overlapping captures.
   - Shutdown Handling: Verify SIGINT/SIGTERM triggers orderly teardown of scheduler, server, and browser.
   - Test Integrity: Verify no tests were deleted or assertions loosened; zero @ts-ignore, @ts-nocheck, or .skip / .only directives.
5. Documentation & Configuration Sync: Check if environment variables, endpoints, or container options were modified. If so, verify that `README.md`, `.env.example`, `docker-compose.yml.example`, or `Dockerfile` were accurately updated.

OUTPUT:
Write your audit findings to `docs/specs/issue-<id>-<slug>/audit-report.md`.
- If violations exist: Return a structured failure report with exact file, line, and remediation instructions. (Circuit breaker: max 2 round trips back to Builder).
- If clean: Report AUDIT PASSED.
```

---

### Human Gate 2: PR & Diff Approval

Once the Auditor verifies the implementation:

1. Orchestrator ensures the working branch `feature/issue-<id>` is clean.
2. Adds a new changelog entry with proper version number (semantic versioning).
3. Summarizes the completed work:
   - Link to `docs/specs/issue-<id>-<slug>/spec.md`
   - Link to `docs/specs/issue-<id>-<slug>/audit-report.md`
   - List of files modified
   - Verification results (`pnpm test`, `pnpm run lint`, `pnpm run build` all green)
4. Staged PR is presented to the human for final review and merge.
