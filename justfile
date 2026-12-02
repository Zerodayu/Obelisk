set shell := ["bash", "-uc"]
set fallback := true

# default: list recipes
default:
    @just --list

# --- helpers ---

_bun pkg cmd:
    cd {{pkg}} && bun run {{cmd}}

_uv cmd:
    cd apps/python-server && uv run {{cmd}}

# --- install ---

# install dependencies for all packages
[group('setup')]
install: install-bun install-etl db-up

# install bun packages (single root workspace install; postinstall writes the backend runtime-env stub)
[group('setup')]
install-bun:
    bun install

# decrypt the root .env.local + .env.prod + .env.docker for editing (re-encrypt with `just env-encrypt`)
[group('setup')]
env-decrypt:
    bun run env:decrypt

# encrypt the root env files (private keys stay in the gitignored .env.keys)
[group('setup')]
env-encrypt:
    bun run env:encrypt

# sync python-server deps + start redis
[group('setup')]
install-etl: redis
    cd apps/python-server && uv sync

# start redis via docker compose (needed by the backend and the ETL service; root compose file)
[group('setup')]
redis:
    docker compose up -d redis

# --- database ---

# start the app Postgres via docker compose (needed by the backend; root compose file, loopback :5432)
[group('setup')]
db-up:
    bunx dotenvx run -f .env.docker -- docker compose up -d db

# apply pending Prisma migrations (DATABASE_URL read from the root .env.local; needs `just db-up` first)
[group('setup')]
db-migrate:
    @just _bun apps/backend db:migrate

# regenerate the Prisma client after a schema change
[group('setup')]
db-generate:
    @just _bun apps/backend db:generate

# seed dev data: one account per role (`<id>@jmcfi.edu.ph` / `password123`) plus a second `<role>1` account for the data-bearing roles (faculty, program_chair, dean, aqau, vpaa — same role, separate user, so you can check which data is shared between users of one role), department, program, active term, course, section A, CLO1-7, plus 3 pending role requests (`pending_faculty`/`pending_dean`/`pending_aqau`) so the System Admin dashboard's Role requests panel has rows to approve. Wipes previous seed rows first. No demo submissions are seeded — run `just db-seed-demo` afterwards to populate the dashboard charts. Re-run this after `just test`: the test wrapper wipes the whole database before and after every run.
[group('setup')]
db-seed:
    @just _bun apps/backend db:seed

# seed the dev-only demo dataset that makes every dashboard graph render: demo terms, 40 demo students, class records/attainment runs, roll-up + CQI + PLAN submissions, approval chains, uploads, audit logs, AI statuses and an archived cluster. Run `just db-seed` first; only `demo-*` rows are reset. The PLO attainment chart needs python-server, so view it with `just dev` (not `just dev-backend`).
[group('setup')]
db-seed-demo:
    @just _bun apps/backend db:seed-demo

# inject departments/programs/sections from a JSON file (additive upserts, never deletes — safe on dev and prod; see apps/backend/scripts/inject.example.json). For the deployed DB use `just db-inject-prod <file>`.
[group('setup')]
db-inject file:
    @just _bun apps/backend "db:inject $(realpath '{{file}}')"

# seed the committed reference data (departments/programs/PLOs) into the dev DB — additive upserts, never deletes, separate from the demo `just db-seed`
[group('setup')]
db-seed-program-plos:
    @just _bun apps/backend db:seed-program-plos

# seed dummy accounts (`<program>-faculty1..5` / `<program>-progchair1..5` / `<department>-dean` @jmc.edu.test / password123) into the dev DB — additive: existing accounts count toward the cap and existing emails are skipped, programs/PLOs/content untouched
[group('setup')]
db-seed-accounts:
    @just _bun apps/backend db:seed-accounts

# export the whole dev database to per-table CSVs (header row + rows; one file per
# table, e.g. exports/user.csv) for later seeding — dev-only, reads DATABASE_URL
# from .env.local
[group('setup')]
db-export:
    @just _bun apps/backend db:export

# import per-table CSVs from a directory back into the dev DB, replacing all
# existing rows (the export side is `just db-export`) — dev-only, reads
# DATABASE_URL from .env.local
[group('setup')]
db-import dir:
    @just _bun apps/backend "db:import $(realpath '{{dir}}')"

# --- dev ---

# run backend + frontend + etl in parallel with colored log prefixes (Ctrl+C stops all)
[group('dev')]
dev: _dev

# start the full stack and open the browser already signed in as a seeded account — real session + cookie, so the backend still enforces everything (accounts from `just db-seed`, DEVELOPMENT=false). `<account>` is a role (`dean`) or a role's second account (`faculty1`)
[group('dev')]
dev-as account:
    #!/usr/bin/env bash
    set -euo pipefail
    account='{{account}}'
    # NOTE: mirrors `ROLE_ACCOUNTS` in apps/backend/prisma/seed.ts / `DEV_ACCOUNTS` in apps/frontend/lib/dev-accounts.ts — keep in sync
    accounts="user faculty faculty1 program_chair program_chair1 dean dean1 aqau aqau1 vpaa vpaa1 system_admin"
    if [[ " $accounts " != *" $account "* ]]; then
        echo "unknown account: $account" >&2
        echo "usage: just dev-as <account>" >&2
        printf '  - %s\n' $accounts >&2
        exit 1
    fi
    exec just _dev "$account"

# sign in as a seeded account and print its session cookie for direct backend calls — also writes apps/frontend/.dev-session/<account>.cookie
[group('dev')]
session account:
    @just _bun apps/frontend "dev-session {{account}}"

# internal: full dev stack. Empty account = plain dev, otherwise probe the seeded
# account and open /dev/session?role=ACCOUNT so the browser starts signed in.
_dev account="":
    #!/usr/bin/env bash
    set -euo pipefail
    account='{{account}}'
    # NOTE: /dev/session 404s without this and next.config.ts blocks prod builds — export here, .env.local untouched
    export DEV_SESSION_ENABLED=true
    # NOTE: real session needs DEVELOPMENT=false or getMe() returns DEV_USER and ignores the cookie
    if [ -n "$account" ]; then
        export DEVELOPMENT=false
        echo "[dev] DEVELOPMENT=false (real session) — .env.local left unchanged"
    fi
    tmp=$(mktemp -d)
    cleanup() {
        for f in "$tmp"/*.pid; do
            [ -f "$f" ] || continue
            pid=$(cat "$f")
            kill -- -"$pid" 2>/dev/null || kill "$pid" 2>/dev/null || true
        done
        wait 2>/dev/null || true
        rm -rf "$tmp"
    }
    trap cleanup EXIT INT TERM HUP

    R=$'\033[0m'
    C_BACKEND=$'\033[1;34m'   # bold blue
    C_FRONTEND=$'\033[1;35m'  # bold magenta
    C_ETL=$'\033[1;33m'       # bold yellow

    open_browser() {
        local url="$1"
        if command -v xdg-open >/dev/null 2>&1; then
            xdg-open "$url" >/dev/null 2>&1 &
        elif command -v powershell.exe >/dev/null 2>&1; then
            powershell.exe -NoProfile -Command "Start-Process '$url'" >/dev/null 2>&1 &
        elif command -v wslview >/dev/null 2>&1; then
            wslview "$url" >/dev/null 2>&1 &
        elif command -v explorer.exe >/dev/null 2>&1; then
            explorer.exe "$url" 2>/dev/null || true
        else
            echo "open manually: $url"
        fi
    }

    base_url="http://localhost:3000"
    session_url="$base_url"
    if [ -n "$account" ]; then
        session_url="$base_url/dev/session?role=$account"
    fi

    # NOTE: wait for the stack, then open the browser; with an account, probe the seeded account first
    (
        for _ in $(seq 1 30); do
            (exec 3<>/dev/tcp/127.0.0.1/3000) 2>/dev/null && { exec 3>&-; break; }
            sleep 1
        done

        if [ -n "$account" ]; then
            # NOTE: backend has to be up too — the probe signs in against it
            for _ in $(seq 1 30); do
                (exec 3<>/dev/tcp/127.0.0.1/8080) 2>/dev/null && { exec 3>&-; break; }
                sleep 1
            done
            if ! (cd apps/frontend && bun run dev-session "$account"); then
                echo "[dev] sign-in probe failed (see above) — missing account? run: just db-seed" >&2
            fi
        fi

        open_browser "$session_url"
    ) &

    # NOTE: setsid gives each service its own PGID==PID so cleanup can kill the whole tree
    setsid bash -c "echo \$\$ > $tmp/backend.pid; cd apps/backend && exec bun run dev" 2>&1 \
        | sed -u "s/^/${C_BACKEND}[backend]${R} /" &
    setsid bash -c "echo \$\$ > $tmp/frontend.pid; cd apps/frontend && exec bun run dev" 2>&1 \
        | sed -u "s/^/${C_FRONTEND}[frontend]${R} /" &
    setsid bash -c "echo \$\$ > $tmp/etl.pid; cd apps/python-server && exec uv run dev" 2>&1 \
        | sed -u "s/^/${C_ETL}[etl]${R} /" &
    wait

# kill any leftover dev processes
[group('dev')]
stop:
    pkill -f 'bun run dev|next-server|next dev|python-server/.venv/bin/dev|uvicorn' || true

# run only the backend (bun watch)
[group('dev')]
dev-backend:
    @just _bun apps/backend dev

# run only the frontend (next dev) — exports DEV_SESSION_ENABLED so the dev-only /dev/session route exists
[group('dev')]
dev-frontend:
    #!/usr/bin/env bash
    set -euo pipefail
    # NOTE: same flag as `_dev` — only justfile-launched dev runs expose the route.
    export DEV_SESSION_ENABLED=true
    exec just _bun apps/frontend dev

# run only the python ETL service (uvicorn reload on :8000)
[group('dev')]
dev-etl:
    @just _uv dev

# --- quality ---

# lint backend + frontend (oxlint, orchestrated by turbo)
[group('quality')]
lint:
    bun run lint

# typecheck via turbo (backend only — frontend has no typecheck script, see apps/frontend/next.config.ts)
[group('quality')]
typecheck:
    bun run typecheck

# format backend + frontend (oxfmt, orchestrated by turbo)
[group('quality')]
format:
    bun run format

# run backend tests (all)
[group('quality')]
test:
    @just _bun apps/backend test

# run backend unit tests
[group('quality')]
test-unit:
    @just _bun apps/backend test:unit

# run backend integration tests
[group('quality')]
test-integration:
    @just _bun apps/backend test:integration

# unit test coverage table (bun builtin — add `test/integration` to the args for the full-suite number, needs `just db-up` and wipes obelisk_dev)
[group('quality')]
coverage:
    cd apps/backend && bun run test -- --coverage '--coverage-include=src/**' test/unit

# run all quality checks
[group('quality')]
check: lint typecheck test

# --- deploy (docker self-hosted stack) ---

# build + (re)start the whole stack in Docker with the root .env.prod (fill it + `just env-encrypt` first) — stop `just dev` first so dev/prod don't mix
# NOTE: the dotenvx wrap injects APP_DOMAIN/DOZZLE_DOMAIN/UMAMI_DOMAIN/TS_AUTHKEY/OBELISK_DB_PASSWORD/UMAMI_DB_PASSWORD/UMAMI_APP_SECRET from .env.docker for compose interpolation (a bare `docker compose up` skips them and caddy's guard refuses to boot)
[group('deploy')]
docker-deploy:
    bunx dotenvx run -f .env.docker -- docker compose up -d --build

# run the stack in local mode (own project, *.localhost on :8443, internal CA) — runs alongside `just docker-deploy` (LOCAL_* from .env.docker)
# NOTE: second -f layers docker-compose.local.yml over the base file — origins are baked, so this rebuilds like docker-deploy does
[group('deploy')]
deploy-local:
    bunx dotenvx run -f .env.docker -- docker compose -p obelisk-local -f docker-compose.yml -f docker-compose.local.yml up -d --build

# stop the local-mode stack only — the prod stack keeps running
[group('deploy')]
local-down:
    docker compose -p obelisk-local down

# follow logs of the local-mode stack (Ctrl+C detaches)
[group('deploy')]
local-logs:
    docker compose -p obelisk-local logs -f

# apply pending Prisma migrations to the local-mode database (needs `just deploy-local` first)
[group('deploy')]
local-migrate:
    docker compose -p obelisk-local exec backend bun run db:migrate-prod

# run the stack behind a Cloudflare Tunnel (no port forward, no public IP) — set TUNNEL_TOKEN in .env.docker first
# NOTE: same compose project as docker-deploy; the overlay swaps in Caddyfile.tunnel and adds the cloudflared connector
[group('deploy')]
deploy-tunnel:
    bunx dotenvx run -f .env.docker -- docker compose -f docker-compose.yml -f docker-compose.tunnel.yml up -d --build

# restart the running containers in place — no rebuild, for config/resource tweaks
[group('deploy')]
docker-restart:
    docker compose restart

# update the app: pull latest code, rebuild images, recreate containers, drop the superseded untagged images (run `just docker-migrate` too if the schema changed)
[group('deploy')]
docker-update:
    git pull --ff-only
    just docker-deploy
    docker image prune -f

# update the app behind the tunnel: same as docker-update, but rebuilds through the tunnel overlay (keeps Caddyfile.tunnel)
[group('deploy')]
docker-update-tunnel:
    git pull --ff-only
    just deploy-tunnel
    docker image prune -f

# apply pending Prisma migrations inside the running backend container (.env.prod — the dev `just db-migrate` reads .env.local)
[group('deploy')]
docker-migrate:
    docker compose exec backend bun run db:migrate-prod

# inject departments/programs/sections from a JSON file into the deployed DB — the file is piped into the backend container, same additive upserts as `just db-inject`; run on the server (needs `just docker-update` first so the script is baked into the image)
[group('deploy')]
db-inject-prod file:
    docker compose exec -T backend sh -c 'cat > /tmp/db-inject.json' < '{{file}}'
    docker compose exec backend bun run db:inject-prod /tmp/db-inject.json

# seed the committed reference data (departments/programs/PLOs) into the deployed DB — additive upserts inside the backend container (needs `just docker-update` first so the seed + JSON are baked into the image)
[group('deploy')]
db-seed-program-plos-prod:
    docker compose exec backend bun run db:seed-program-plos-prod

# seed dummy accounts into the deployed DB — additive only (no deletes/updates to existing rows, no program/PLO/content writes), skips existing emails and fills each program to 5 faculty + 5 chairs and each department to 1 dean; needs `just docker-update` first so the script is baked into the image
[group('deploy')]
db-seed-accounts-prod:
    docker compose exec backend bun run db:seed-accounts-prod

# NOTE: bunx directly, not a package script — a script wrapper only exists in the image after a rebuild
# check for pending Prisma migrations without applying them (read-only; no rows from `just db-check` = the DB was never migrated)
[group('deploy')]
db-status:
    docker compose exec backend bunx prisma migrate status

# list the app DB tables (psql `\dt`) — pass `obelisk_dev` for the dev database
[group('deploy')]
db-check db="obelisk":
    docker compose exec db psql -U obelisk -d {{db}} -c '\dt'

# interactive psql shell on the app Postgres for ad-hoc queries (`\q` to exit)
[group('deploy')]
docker-db-shell db="obelisk":
    docker compose exec db psql -U obelisk -d {{db}}

# stop the Docker stack (containers stay around for lazydocker; `docker compose down -v` also drops the uploads volume)
[group('deploy')]
docker-down:
    docker compose down --remove-orphans

# full reset: remove containers, networks, and volumes (WIPES the DB + uploads), then drop all unused images + build cache — `just docker-deploy` rebuilds from scratch. DESTRUCTIVE: deletes all data.
[group('deploy')]
docker-reset:
    docker compose down -v --remove-orphans
    docker system prune -a -f

# follow logs of all services (Ctrl+C detaches, containers keep running)
[group('deploy')]
docker-logs:
    docker compose logs -f

# reload caddy in place after editing the Caddyfile — no rebuild, no downtime
[group('deploy')]
docker-caddy-reload:
    docker compose exec caddy sh -c 'caddy reload --config "${CADDYFILE:-/etc/caddy/Caddyfile}"'
