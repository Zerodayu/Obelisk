# NFR evidence

**Commit:** `9a5f144b8f3d6844980f9f32f8a291b1078e3d68`

## NFR-02 — System Responsiveness

**Recorded evidence:** `system-docs/evidence/20261012T013819Z-pre-uat/PT-*.txt`, especially `PT-007`, `PT-008`, `PT-009`.

**Correct 120-burst wording:** **99×200 + 21×429**, `errorPct=17.5`, intentional rate-limit rejection + `Retry-After`; not “no errors.” Use “no unintended errors.” **Meaning:** out of 120 concurrent requests, 99 returned HTTP 200 OK; 21 returned HTTP 429 Too Many Requests because the global rate limit was exceeded. 429 is expected rate limiting, not a crash; `Retry-After` says when to retry.

**Current rate limit:** `apps/backend/src/index.ts` `.use(rateLimit({ max: 250, duration: 15 * 60 * 1000 }))`. Repo docs saying 100/15min are stale.

## NFR-03 — Operational Stability

**60-second evidence:** `PT-007` — `n=60`, `errorPct=0`, `statuses={200:60}`, no memory growth.

**120-burst evidence:** historical `PT-008` — `n=120`, `statuses={200:99,429:21}`, `errorPct=17.5`, `Retry-After`, rate-limit recovery window. **Current-250 rerun (`PT-008-current-250.txt`):** `n=120`, `statuses={200:120}`, `errorPct=0`, no `Retry-After`, no 429/5xx; equivalent rerun, original command/target not recorded.

**Re-upload evidence:**

- `apps/backend/src/v1/ingest/service.ts` `persistAttainment()` creates new `ComputationRun`.
- Same-job `saveJob()` idempotent; repeated save replays summary.
- `apps/backend/src/v1/cqi/service.ts` `loadAttainmentRows()` selects latest `ComputationRun` per section.
- `apps/backend/test/integration/cqi.test.ts` `gap analysis reads only the latest computation run after a re-upload`.
- CQI test verifies `programAvgPct=90`, no double-count.

**Correct wording:** re-upload appends `ComputationRun`; current CQI gap analysis does not double-count in tested path. Not every rollup verified.

## NFR-05 — Data Protection and Access Control

**Auth:** `apps/backend/src/v1/auth/service.ts`.

- `Bun.password.hash`.
- `Bun.password.verify`.
- Local check produced `$argon2id$v=19`.
- Better Auth `sign-out` calls `deleteSession`.
- `apps/backend/src/v1/auth/controller.ts` `disableCookieCache: true`.
- `apps/backend/prisma/schema/02-auth.prisma` `session`.

**RBAC/unit scope:** `apps/backend/lib/role-access.ts`, `apps/backend/lib/unit-scope.ts`, `apps/frontend/lib/role-access.ts`, `apps/frontend/lib/form-tags.ts`, role-access sync tests. Cross-unit `UnitScopeError` → **403**.

**Recorded evidence:** `UT-011`, `UT-012`, `ST-NF-001`, `ST-NF-002`, `ST-NF-004`, `ST-NF-009`, `IT-008`.

**Encryption evidence to verify before claiming:**

- Public HTTPS/TLS version — `Caddyfile` has automatic HTTPS + HSTS.
- CSP — not found in current repo.
- Postgres encryption-at-rest — not proven.
- Internal DB TLS — not proven.
- Sensitive-field encryption — not proven.
- `docker-compose.yml` `db-data` persisted volume ≠ encrypted-at-rest.

**Section 4.12.4 note:** actual `# FINAL MANU(CLEAN)` title is `System Security and Vulnerability Mitigation`, not proof of encryption-at-rest. NFR-05 itself says encryption not tested.

## NFR-06 — Future-Readiness and Extensibility

**Architecture evidence:** `apps/backend/src/v1/<feature>`, `controller/service/model`, `apps/backend/lib`, `apps/frontend`, `apps/python-server`, `packages`, `SYSTEM-DESIGN.md`.

**CI evidence:** no `.github/workflows` in current repo. Manuscript claims GitHub Actions ran on every push; current repo doesn’t contain workflow proof.

**Historical coverage:** `system-docs/evidence/20261012T013819Z-pre-uat/UNIT-coverage-run.txt` — **96.44% lines / 91.33% functions**, 236 tests, `bun test --coverage`.

**Current coverage:** `UNIT-coverage-run.txt` in this folder — **287 passed / 0 failed / 7,195 assertions**; **91.85% lines / 89.32% functions**.

**Correct wording:** choose one run; don’t mix historical/current counts.
