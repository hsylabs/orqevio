# Orqevio: notes for agents

## Phase

Orqevio is **in production** since 1.0.0. Every copy (Cloudflare, Docker or Node) keeps its owner's data, and that data must survive each update. Compatibility with what earlier versions wrote is required.

## Stored data

- A schema change ships with its migration in `apps/server/drizzle/` (`pnpm db:generate`), and works when updating from the previous version.
- A published migration is never edited: `apps/server/drizzle/checksums.json` and `apps/server/test/migrations.test.ts` hold them fixed.
- A backup made by an earlier version can still be restored (`apps/server/test/backups.test.ts`).

## API and MCP

- Additive by default: new fields, endpoints and tools. What already exists answers the same.
- Changing existing behaviour needs the owner's approval and a note under `### Changed` in the `## [Unreleased]` section of `CHANGELOG.md`.

## Tests

- Before every PR, run `pnpm typecheck && pnpm test && pnpm build`; CI runs the same on every PR.
- End-to-end tests run against a built, running server on a fresh copy: see the comment at the top of `apps/web/playwright.config.ts`. Run only the specs a change touches.
- The full level (end-to-end in Chromium, Firefox and WebKit, the Cloudflare package and the Docker images) runs in CI on the release PR from `develop` to `main`.

## Branches and releases

- Branch from `develop` and open the PR into `develop`. Never push to `develop` or `main`.
- Releases follow `RELEASING.md`. Agents stop at the release PR into `main`: the owner merges it and pushes the tag.

## Language

- Code, comments, logs and commit messages are in English.
- Every text a person reads is written in twenty languages (ar, de, en, es, fr, hi, id, it, ja, ko, nl, pl, pt, ru, sv, th, tr, vi, zh-Hans, zh-Hant): the app in `apps/web/src/i18n/locales/`, its default names in `packages/shared/src/locales.ts`, the installer in `packages/create-orqevio/src/messages/` and orqevio.com in `apps/site/src/i18n/`.
