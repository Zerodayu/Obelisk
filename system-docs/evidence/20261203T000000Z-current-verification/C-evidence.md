# C-04 / C-05 / C-07 evidence

**Commit:** `9a5f144b8f3d6844980f9f32f8a291b1078e3d68`

## C-04 — End-user devices and browsers

**Current source:** no hardcoded OS/browser restriction found in `apps/frontend`; responsive Tailwind UI.

**Supported list in manuscript:** Windows, macOS, Linux; Chrome, Firefox, Edge, Safari.

**Recorded raw evidence:** `system-docs/evidence/20261012T013819Z-pre-uat/ST-NF-007.txt`.

- Tested **Zen Browser + Brave** on desktop/tablet.
- Mobile tested at ~390×844.
- Mobile functional but not optimized.
- Desktop/tablet recommended.

**User-provided verification:** Chrome, Firefox, Safari; Windows, macOS, Linux. See `USER-PROVIDED-EVIDENCE.md`.

**Correct wording:**

- Supported list is not same as tested list.
- Keep **mobile works but not optimized; phone/mobile not recommended; desktop/tablet recommended**.
- Keep **specific tested browsers/OS** separate from supported list.
- **Edge** is not separately confirmed by user-provided raw evidence unless attached.

## C-05 — Synthetic-data sandbox and program scope (11 programs, 7 colleges)

**Scope in manuscript:** 11 programs, 7 colleges.

**Current repo seed evidence:**

- `apps/backend/prisma/seed.ts` `just db-seed` → **CITE + BSIT**, synthetic data, production guard.
- `apps/backend/prisma/program-plos.json` → **7 colleges + 10 programs**.
- With `just db-seed`, **7 colleges + 11 programs** can result.
- `apps/backend/prisma/seed-demo.ts` `just db-seed-demo` → synthetic demo data, refuses production.
- `system-docs` evidence says no real student data; `testing_results.md` says synthetic workbook data.
- `apps/backend/prisma/seed-demo-fixtures.ts` → synthetic demo names/students.

**Sandbox evidence in manuscript:** `# FINAL MANU(CLEAN)` §4.12.12 says isolated sandbox, own synthetic DB, no production connection, no real records.

**User-provided verification:** testing covered different offices/programs, not just BSIT. See `USER-PROVIDED-EVIDENCE.md`.

**Correct wording:**

- **11 programs / 7 colleges** scope.
- synthetic-only, no real student data.
- multi-office/program tested.
- remove BSIT-only claim if supported.
- separate intended scope from tested scope.

## C-07 — Production hosting and scheduled backup

**Current repo:** self-hosted Docker/Caddy; `docker-compose.yml` `db-data`; no scheduled production backup job; no production test; `.github/HOME_SERVER_SETUP.md` manual `pg_dump`; sandbox backup in manuscript §4.12.7 is not production schedule.

**User-provided verification:** production hosting **Hostinger**; scheduled backup based on **Hostinger plan**. See `USER-PROVIDED-EVIDENCE.md`.

**Add to prove C-07:** Hostinger account/project evidence, backup schedule/frequency, plan name, retention, ownership, restore-test result.

**Current repo proof status:** no Hostinger config in repo; no production backup schedule in repo.
