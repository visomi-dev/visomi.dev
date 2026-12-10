# visomi.dev

Personal engineering portfolio built with Nx, Astro and Angular, using the runtime and tooling from
[visomi-stack](https://github.com/visomi-dev/visomi-stack).

The public portfolio keeps its original content, design, WebGL background, printable CV, brand assets
and English/Spanish URLs. The Angular app provides owner sign-in and protected contact/metrics screens
under the localized administrative namespace.
Contact submissions use PostgreSQL; social images use the existing BullMQ/Redis worker.

## Projects and routes

| Project        | Responsibility                                                                                    | Routes                                                                                                                                                                                                  |
| -------------- | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `web-gateway`  | Owns HTTP, shared authentication, PostgreSQL, telemetry and worker lifecycle                      | Single entrypoint                                                                                                                                                                                       |
| `web-site`     | Astro portfolio, bilingual blog and contact form                                                  | `/`, `/journey/`, `/projects/`, `/resume/`, `/contact/`, `/privacy/`, `/blog/`, `/blog/page/<n>/`, `/blog/<slug>/`, and `/blog/rss.xml` with `/es/` equivalents. Also `/sitemap.xml` and `/robots.txt`. |
| `web-app`      | Private Angular shell, owner sign-in and protected list/detail                                    | `/app/{en,es}/admin/auth/sign-in`, `/app/{en,es}/admin/...`                                                                                                                                             |
| `web-api`      | Import-safe Express composition, health/readiness, contact API and minimal private authentication | `/api` when embedded                                                                                                                                                                                    |
| `web-realtime` | Stack transport infrastructure; no product/business routes                                        | Owned by gateway when authentication is configured                                                                                                                                                      |
| `web-edge`     | Optional, undeployed Cloudflare path guard; local build/tests only                                | Prepared route configuration                                                                                                                                                                            |
| `worker`       | Social-image validation, Chromium rendering and artifact promotion                                | Protected `/api/internal/social-images`                                                                                                                                                                 |

`apps/ng-website` is retained as an archived reference and excluded from active Nx projects.
The old composition server and unsafe shared-environment Jest E2E harnesses have been replaced.

## Development and verification

Use the Node version in `.node-version` and pnpm 12.15.0. Configuration names/placeholders are in
`.env.example`; never commit environment values. Local Compose creates only development PostgreSQL
and Redis; it does not provision or change the existing external services.

```sh
pnpm install --frozen-lockfile
pnpm nx build web-gateway
pnpm nx run web-gateway:serve
pnpm nx run web-api:serve
pnpm nx run web-site:serve
pnpm nx run-many -t lint typecheck typecheck-tests deployment-check --parallel=2
pnpm nx run-many -t test --parallel=2
pnpm nx run-many -t e2e --parallel=1
pnpm nx run web-gateway:container-check
pnpm nx run web-gateway:jaeger-check
```

Builds/startup never migrate a database. Use an explicitly approved destination when running
`pnpm nx run backend-shared:db-migrate`. Isolated tests create unique local Compose projects and
synthetic identities; they never reuse ambient database credentials or an already-running application.
Production runtime startup is `node dist/apps/web/gateway/main.js`, normally on port 8080.
For public-site inspection without configured dependencies, explicitly set `DISABLE_WORKER=true`;
contact readiness remains unavailable until the PostgreSQL schema is present.

## Blog

Each directory under `content/blog/` has a `metadata.json` file with the translation key and localized slug,
title, summary, status, and ISO publication date. Use `null` for an undated draft. Put the article markup in
`en.html` and `es.html`. The sync validates metadata and HTML before writing, then inserts or updates rows by
locale and slug. Keep the locale and slug stable for each translation. To withdraw a post, set its status to
`draft` and sync again. The sync leaves database rows missing from the source files in place. Published posts
appear once their publication time has passed. Each RSS feed includes up to 50 recent posts.

To try this with disposable PostgreSQL, choose an unused loopback port and a project name unique to your checkout.
The values below are synthetic.

```sh
BLOG_POSTGRES_PORT=55432
BLOG_DATABASE_URL="postgresql://blog_fixture:synthetic-blog-password@127.0.0.1:${BLOG_POSTGRES_PORT}/blog_fixture"
COMPOSE_PROJECT_NAME=visomi-blog-dev POSTGRES_PORT="$BLOG_POSTGRES_PORT" HOST_BINDING=127.0.0.1: \
  POSTGRES_DB=blog_fixture POSTGRES_USER=blog_fixture POSTGRES_PASSWORD=synthetic-blog-password \
  SESSION_SECRET=synthetic-compose-interpolation-only podman compose --env-file /dev/null up -d --wait postgres
DATABASE_URL="$BLOG_DATABASE_URL" pnpm nx run backend-shared:db-migrate
DATABASE_URL="$BLOG_DATABASE_URL" pnpm nx run web-site:blog-sync
DATABASE_URL="$BLOG_DATABASE_URL" pnpm nx run web-site:serve
```

Run `blog-sync` explicitly after editing posts. The gateway passes its PostgreSQL resource to Astro, and Astro dev
and preview open a pool on the first blog request. Use `pnpm nx run web-site:preview` for the standalone preview
build. Blog pages return HTTP 503 when the database is unavailable.

### Publishing blog posts to production

Use a Railway CLI with `--tunnel-only` support, sign in with `railway login`, and verify that your account has
access to the production project and its Postgres service. Use the repository's Node and pnpm versions. The tunnel
cleanup below uses `lsof`.

1. Edit the metadata and localized HTML under `content/blog/`. Open a PR and merge it after review. Work from the
   merged revision and wait for the Railway gateway deployment to succeed. Its `preDeploy` step runs the database
   migrations. Publish the content by running the sync explicitly.
2. From a dedicated terminal, set `BLOG_RAILWAY_PROJECT='<project-id>'` and `BLOG_TUNNEL_PORT='<local-port>'`, using
   an unused local port. Start the tunnel in the foreground. Redirect both output streams because the CLI includes
   database credentials in its output.

   ```sh
   railway connect Postgres --project "$BLOG_RAILWAY_PROJECT" --environment production \
     --tunnel-only --port "$BLOG_TUNNEL_PORT" >/dev/null 2>&1
   ```

3. In a second terminal, set the same two variables. Confirm that the tunnel is listening with
   `lsof -nP -iTCP:"$BLOG_TUNNEL_PORT" -sTCP:LISTEN`. From the repository root, pipe the production Postgres variables
   directly to Node. The script rewrites the connection URL to use the local tunnel and passes it to the sync as
   `DATABASE_URL` in the child process environment.

   ```sh
   railway variables --service Postgres --project "$BLOG_RAILWAY_PROJECT" --environment production --json |
     node -e '
       const { readFileSync } = require("node:fs");
       const { spawnSync } = require("node:child_process");
       try {
         const { DATABASE_URL } = JSON.parse(readFileSync(0, "utf8"));
         const port = Number(process.argv[1]);
         if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error();
         const url = new URL(DATABASE_URL);
         if (!["postgresql:", "postgres:"].includes(url.protocol)) throw new Error();
         url.hostname = "127.0.0.1";
         url.port = String(port);
         const sync = spawnSync("pnpm", ["nx", "run", "web-site:blog-sync"], {
           env: { ...process.env, DATABASE_URL: url.href },
           stdio: ["ignore", "inherit", "inherit"],
         });
         process.exitCode = sync.status ?? 1;
       } catch {
         console.error("Could not prepare the production blog sync.");
         process.exitCode = 1;
       }
     ' "$BLOG_TUNNEL_PORT"
   ```

4. Verify the affected posts and the blog listings in both languages, along with `/blog/rss.xml`,
   `/es/blog/rss.xml`, and `/sitemap.xml`. To withdraw a translation, merge a change setting its status to `draft`,
   run the sync again, and verify it has disappeared from the listings, feed, and sitemap and its direct URL is 404.
5. Record the tunnel listener's PID from `lsof`, then press Ctrl+C in the tunnel terminal. Run the same `lsof`
   command again. If the tunnel's child `ssh -N` process still owns the port, stop that PID with `kill <pid>`.
   Confirm the recorded process has exited with `ps -p <pid> -o comm=` and recheck the port for listeners.

## Security contact

Renew `Expires` in `apps/web/site/public/.well-known/security.txt` before the last 30 days. Set an explicit UTC
timestamp up to one year after renewal, verify the contact URL, and release the updated file. The site unit test
fails once the remaining validity drops below 30 days.

## Private owner access

Reuse the existing stack identity with a verified email. Set `AUTH_ORIGIN`, `AUTH_RP_ID`, `SESSION_SECRET`
and `OWNER_EMAIL`, optionally pinning `OWNER_USER_ID`. SMTP and/or the configured TOTP factor supplies
the stack's second-factor proof. No public signup, password reset, OAuth enrollment or account-management
routes are exposed. Missing owner/auth configuration denies access. The owner enters through
`/app/en/admin/auth/sign-in` or `/app/es/admin/auth/sign-in`; authorization is enforced again on every
contact API request. Retired entrypoints and unknown app routes return 404 without a compatibility
redirect. The localized app roots also return 404.
The Angular implementation groups password sign-in under `auth/password/sign-in` and owner session,
guard and interception under `auth/session`, following the stack's authentication feature organization.
Private responses are `private, no-store`. Authorized list/detail HTML can contain private data during
SSR; HTTP transfer caching is disabled, and message content is rendered as escaped text. Telemetry
export is disabled unless explicitly enabled by an operator.

## Migration and release

[Migration provenance, parity and source inventory](docs/migration/README.md) describe the integration.
[Contact cutover and rollback](docs/migration/contact-cutover.md) cover dry-run, freeze/drain, exclusive
backups, reconciliation, idempotency and preservation of post-cutover submissions during rollback.

The integration prepares one PR into main. Merge, deployment, provisioning, DNS/credential changes,
and reading or migrating real contact data require separate authorization.
