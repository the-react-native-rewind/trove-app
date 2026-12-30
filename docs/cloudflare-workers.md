# Cloudflare Workers hosting for the web app

This is the Cloudflare Workers path for the Expo web export of Trove (`app.troving.app`). It sits beside the existing Vercel project settings and does not change the iOS app in `nitro/`.

The web app is a single-page application (`expo.web.output` is `single`). The export writes `dist/index.html` plus static assets. Workers serves files from `dist/` and falls back to `/index.html` for client routes such as `/sign-in`, `/sign-up`, and `/oauth/consent`.

## Requirements

- Node 24
- `npm ci`
- Build-time variables (public client values, not Worker runtime secrets):
  - `EXPO_PUBLIC_SUPABASE_URL`
  - `EXPO_PUBLIC_SUPABASE_ANON_KEY`
- Optional: `EXPO_PUBLIC_MCP_RESOURCE_URL`
- Wrangler 4.135.0 or later (this repo pins a current 4.x release). Preview deploys need that version.

Do not commit `.env` or new copies of the Supabase values. On Workers Builds, set the `EXPO_PUBLIC_*` variables as **build** variables so `npx expo export -p web` can inline them.

## Commands

Install, then build the same export Vercel uses, and check Workers static-asset limits (25 MiB per file):

```bash
npm ci
npm run build:workers
```

`npm run build:workers` runs `npx expo export -p web` and then `node ./scripts/check-workers-assets.mjs`.

Serve that export locally in the Workers runtime:

```bash
npm run dev:workers
```

`dev:workers` rebuilds, then starts `wrangler dev`. Deep links such as `http://localhost:8787/sign-in` should return the SPA shell.

Production deploy (push to `main` on Workers Builds, or from a machine with Cloudflare credentials):

```bash
npm run deploy:workers
```

That rebuilds, then runs `wrangler deploy`.

Branch or pull-request preview:

```bash
npm run preview:workers
```

That rebuilds, then runs `wrangler preview`. The Preview name defaults to the current git branch.

## Workers Builds

Connect this repository to the Worker named `trove-app` on account `d60e47f7f22eddc62fe565b3aa18d252`.

| Setting | Value |
| --- | --- |
| Production branch | `main` |
| Install | `npm ci` (Workers Builds default for this lockfile) |
| Build command | `npm run build:workers` |
| Deploy command | `npx wrangler deploy` |
| Preview command | `npx wrangler preview` |
| Preview builds | On, for branches and pull requests that are not `main` |
| Node | 24 (Workers Builds default) |

Pushes to `main` deploy production. Other branches and pull requests get Preview URLs.

`wrangler.jsonc` enables `workers.dev` and Preview URLs. It does not set routes or custom domains. Attach `app.troving.app` later in the Cloudflare dashboard if you want that hostname.

## Routing and indexing

- Existing files in `dist/` are served as files, including anything exported from `public/` such as `/.well-known/` files.
- Every other path returns `dist/index.html` with status 200, matching the current Vercel fallback.
- A missing `/.well-known/` path returns 404 instead of the SPA shell, so a future association file is not masked by `index.html`.
- Hosts other than `app.troving.app` send `X-Robots-Tag: noindex, nofollow`. That covers local `wrangler dev`, `*.workers.dev`, and Preview URLs. Cloudflare also adds `noindex` on `workers.dev` Preview URLs.

## What this does not change

- Vercel can keep installing with `npm ci`, building with `npx expo export -p web`, and falling back to `/index.html`.
- The EAS Hosting workflow in `.eas/workflows/deploy-web-production.yml` is unchanged.
- `nitro/` is unchanged.
