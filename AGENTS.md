<!-- BEGIN:turborepo-agent-rules -->

# This is NOT the Turborepo you know

Turborepo configuration, task behavior, and CLI commands can vary between installed versions and may differ from your training data. Resolve the `turbo` package from this file's directory or relevant workspace; in monorepos, it may not be visible from the repository root. For example, run `node -p "require.resolve('turbo/package.json')"` from a workspace that depends on `turbo`.

Read `docs/README.md` inside that installed package first, then read the relevant pages from its `docs/` directory before changing Turborepo configuration or commands. Heed deprecation notices. These bundled docs match the installed package version and are available without network access.

This block is written and re-added by `turbo` before repository-scoped commands when an AI agent is detected. In the Turborepo source repository, its template is defined in `crates/turborepo-cli/src/cli/agent_guidance.rs`. Removing the managed block while updates are enabled means a later qualifying invocation will add it again. Set `"agentGuidance": false` in the root `turbo.json` or `turbo.jsonc` to opt out; this does not remove an existing block. Keep the block committed with your work to avoid an uncommitted change on the next agent invocation.
<!-- END:turborepo-agent-rules -->

# Obelisk

Obelisk — JMCFI outcomes-based education (OBE) assessment system. Bun + Turborepo; `apps/backend` (Elysia/Prisma/Postgres), `apps/frontend` (Next.js), `apps/python-server` (FastAPI ETL/analytics); institutional forms digitize the JMCFI WIN-OBE manual (`system-docs/JMCFI_WIN-OBE_Forms_F01-F41_xref.md`, 41 canonical forms).

> Index only. Rules and commands live in app `AGENTS.md`, `.agents/skills/`, and `system-docs/`; architecture lives in root `SYSTEM-DESIGN.md`; work state in root `ROADMAP.md`.

## Docs

- `SYSTEM-DESIGN.md` (merged architecture; app-level docs are forwarding links)
- `ROADMAP.md` (work state; moved from `system-docs/roadmap.md`)
- `apps/backend/AGENTS.md` + `apps/frontend/AGENTS.md` + `apps/python-server/AGENTS.md`
- `system-docs/JMCFI_WIN-OBE_Forms_F01-F41_xref.md` + `system-docs/JMCFI-WIN-OBE-Forms-Digitization-Reference.md`

## Skills

- `apps/frontend/.agents/skills/` (Next.js/frontend conventions; app-specific project rules)
