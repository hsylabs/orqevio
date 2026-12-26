# Orqevio

**English** · [Español](README.es.md)

**A workspace where you organize your projects, document what you know and keep your credentials safe. Everything is within reach for you and your AI agents, with permissions you control.**

Orqevio brings together four pieces, and only those four:

| Module | What's included |
| --- | --- |
| **Tasks** | Workspaces, projects, Kanban boards, columns, cards, labels, due dates, checklists, cards ticked off as completed, archive and attachments, in the order you choose. Cards move between boards, and boards between projects. |
| **Docs** | Nested pages in a block editor that saves Markdown: tables, code, callouts, toggles, equations, Mermaid diagrams, emoji, images, video, audio, PDFs and files, and direct links to tasks. A project can be marked as general documentation, listed in its own section of the sidebar. |
| **Vault** | End-to-end-encrypted credentials and private notes, two-step verification codes (TOTP), import and export, a password generator, a recovery key and auto-lock. |
| **Agents (MCP)** | An MCP server with per-workspace permissions, so agents can do nearly everything you do with tasks and docs: look things up, write, rearrange, attach files and tidy up. It connects with OAuth (for example, as a Claude connector) or with a token. |

The key design decision: **the vault is walled off from agents.** No token can reach it, not even its encrypted contents, and the server never knows your secrets.

And **nothing an agent does is final.** Every change can be undone for 30 days, and what an agent deletes goes to the trash, which only you can empty. No agent can delete anything for good, delete a workspace or your account, or touch the tokens, the settings or the vault.

**Each copy of Orqevio belongs to one person.** There's no sign-up and no email: you claim your copy once with a setup code, and from then on you sign in with an access key.

---

## Highlights

- **Tasks and documents, linked both ways.** Type `@` in a document to link a task, and the link shows up on both sides. You can also link documents from the card.
- **An editor like Notion, in the Markdown GitHub reads.** Each block has a handle to move it or turn it into another, and a "+" to insert one below; `/` and the Markdown shortcuts work as you type. Tables you edit from a bar, with totals under their columns of numbers and a view to sort, filter, add up by month or lay on a calendar, code with its language and colors, GitHub's alerts, toggles, images with their width and caption, LaTeX equations and Mermaid diagrams; emoji by their name (`:rocket`), and video, audio and PDFs that play or show where they are linked. What is saved is still the Markdown your agents and GitHub read.
- **Comments on cards.** You and your agents talk on a card in Markdown. Each edits only their own comments; you can delete any, an agent only its own. The board shows how many each card has.
- **Pages you can take with you.** Download a page as Markdown, with its files and, if you want, its subpages, or print it or save it as PDF, dark on white.
- **Watch your agents work.** When an agent creates or moves a card, you see it appear with a blue halo and the agent's name, and you get a notification. The dot in the logo turns blue while they work.
- **No stepping on each other's toes.** Documents and card descriptions use optimistic versioning: if an agent edits a page or a card while you're writing, Orqevio lets you know and you choose which version to keep.
- **Nothing is lost by mistake.** What you delete waits 30 days in the trash with everything it held: a page with its subpages and files, a column with its cards. Undo it right away from the notice, or restore it later with one click.
- **Every change has its history, and can be undone.** Each page and card keeps 30 days of changes, by people and by agents: who changed what and when, and for texts what changed line by line, like a diff. Undo one change, put back an earlier version, or take back everything an agent did from a point on; if someone changed the same thing since, Orqevio asks first.
- **Your data, safe and yours.** Your copy backs itself up every day, apart from its data, and you restore any of the last 7 daily ones, of the last 7 you made, or the one made before your last restore, from **Settings**. **Export your data** gives you everything as a ZIP you can read without Orqevio: tasks in JSON, documents in Markdown and the attachments.
- **Keyboard first.** `⌘K`/`Ctrl K` opens the command palette to search and jump anywhere; `⌘\` hides the sidebar; and you can rearrange the whole Kanban board from the keyboard (space to pick up, arrow keys to move, space to drop), with screen reader announcements.
- **A look of its own.** Warm paper, ink and two signal colors: khaki for you, ultramarine for your agents. Editorial type (Fraunces) over a restrained interface (Instrument Sans). Light and dark themes, with text colors tuned to WCAG AA contrast.
- **In your language.** The app and the installer speak English, Spanish, French, Portuguese, Italian, German, Dutch, Polish, Swedish, Russian, Turkish, Indonesian, Vietnamese, Arabic, Hindi, Thai, Japanese, Korean and Chinese (Simplified and Traditional). Your copy takes your browser's language when you claim it, and you can change it anytime in **Settings**.

## Undo and recover

Everything people and agents change can be taken back for 30 days.

**Trash.** Deleting a project, a board, a column, a card or one of its comments, a page, a file, a label, a checklist or one of its items, or the link between a card and a page, sends it to **Trash**, in the sidebar, with everything it held. Right after deleting, **Undo** in the notice brings it back. In **Trash**, one line each, you see what each item is, where it was and what it holds, who deleted it and when; what was deleted inside something else waits inside it. **Restore** brings it back where it was with what it holds; when there is something to decide first (its place is in the trash too, or gone, or a name is taken there), it asks before doing anything. Pick several to restore them together, each with where it goes in sight, or to delete them for good, after seeing how much goes with them. After 30 days, the trash empties itself.

**History.** **History**, in the menu of a card or a page, lists its changes of the last 30 days: what changed, who changed it (a person, or which agent) and when. For a page's content or a card's description, **See what changed** shows the lines added and removed.

**Undo.** In the history:
- **Undo** puts back what one change changed, without touching what changed after it. What it added goes to the trash, and what it deleted comes back.
- **Undo everything Claude did from here**, on an agent's change, takes back all that agent did from that change on, across cards and pages, after saying what that covers. More than 500 changes go back in batches of up to 500, the newest first, each shown before it is undone. What the agent changed in projects, boards, columns and labels has no history: it is listed as not undone, with a link to it in the trash when it is there.
- **Restore this version** puts a page's content or a card's description back as it was.

If someone changed the same thing after the change you undo, Orqevio says who and asks first. Undoing is a change of its own, so it can be undone too. Only people undo.

**Backups.** Beyond 30 days, or if something goes wrong, the daily backups bring the whole copy back as it was on a given day: in **Settings → Backups**, pick one and restore it after typing your access key. Before restoring, the copy backs itself up as it is. Your access key stays the one you use now, and agents whose access you took away since then don't get it back. See [With Docker](#with-docker-recommended-for-production) and [On Cloudflare](#on-cloudflare-with-one-command) for where they are kept.

**What agents may delete and move.** Each token and OAuth connection has the permission **Can delete and move**. With it, an agent can delete what it can write, always to the trash, and move cards to another board and files to another card or page. New tokens and connections have it unless you untick it; those made before 1.1.0 don't until you turn it on in **Agents**, where each one has the switch. Without it, an agent can still archive cards, and move cards within their board and pages within their project.

## Architecture

```
apps/web        React 19 + Vite · TanStack Query · React Router · Tailwind CSS 4
                TipTap 3 (native Markdown) · dnd-kit · Radix UI · cmdk
apps/server     Hono · Drizzle ORM · SQLite (FTS5) · official MCP SDK
                Node 22 (Docker) or Cloudflare Workers + Durable Objects + R2
packages/shared zod schemas, permissions and types shared by the API, MCP and client
```

```
         Browser (session)                  MCP client (OAuth or bearer token)
                 │                                          │
           REST /api/*                                 POST /mcp
                 │                                          │
                 └───────────────► Domain services ◄────────┘
                            (permissions and validation)
                                          │
                                  SQLite (one file) ── in-memory events ──► real-time WebSocket
```

- **One domain layer.** The app's REST API and the MCP tools call exactly the same services. Every operation checks access to the workspace and the specific permission (`tasks:read`, `tasks:write`, `docs:read`, `docs:write`), so the rules are enforced in one place.
- **Markdown as the canonical format.** Documents and descriptions are stored as Markdown (GFM). It's portable, readable and what LLMs understand best. Internal references are ordinary links: `[Title](/card/<id>)` and `[Title](/doc/<id>)`. What the editor can't show, such as HTML other than a `<details>` or an `<img>`, stays in the document as it was written: it shows its source, and editing the rest of the page doesn't change it.
- **One copy, one database.** Each copy belongs to one person and keeps everything in SQLite, with synchronous transactions. The same code runs in two places:
  - **Your own server (Docker or Node):** a single file (`DATA_DIR/orqevio.db`) plus the attachments folder.
  - **Cloudflare:** a Worker serves the web app and sends `/api` and `/mcp` to a single Durable Object, which keeps the data in its own SQLite database; attachments go to R2.
- **Streamed attachments.** The browser sends the file as is (not as a form), and the server streams it straight to disk or R2, checking its size and its real type. Memory and CPU use don't grow with the size of the file.
- **Full-text search.** FTS5 indexes over the titles and contents of cards and documents, and the comments on cards, ignoring case and accents ("cafe" finds "Café"), with title matches ranked first.
- **Real time without extra infrastructure.** Every change goes out to connected browsers over WebSocket (`/api/workspaces/:id/live`). The connection is only accepted with a session and from the app's origins; the browser sends a heartbeat every 25 s and reconnects on its own.
  - **On Node,** every heartbeat checks the session again. If you run Orqevio behind a reverse proxy, the proxy must allow WebSocket (Caddy and Traefik do by default; in Nginx, add the `Upgrade` and `Connection` headers).
  - **On Cloudflare,** connections hibernate: the platform answers the heartbeat without waking the Durable Object, so an idle copy uses no resources. Access is checked when a browser connects, before each change is delivered, and right after you sign out, change your access key or recover access.
- **Stable ordering.** Projects, boards, columns, cards, pages, checklists and their items use fractional indexes (`COLLATE "C"`), so moving an item updates a single row.

## Security model

**Access and sessions**
- No sign-up and no passwords: you claim your copy once with the setup code and sign in with a random 160-bit key. The server stores only the SHA-256 hash of each and compares them in constant time.
- The session lives in an `HttpOnly`, `SameSite=Lax`, `Secure` cookie (with the `__Host-` prefix over HTTPS). The database stores only its SHA-256 hash.
- Cookie-authenticated writes are only accepted from the `APP_URL` origins (CSRF protection). Changing your access key signs out your other sessions, and recovering access signs out all of them.
- Strict headers: a CSP with no inline scripts, `frame-ancestors 'none'`, `nosniff`, HSTS over HTTPS and Permissions-Policy.
- Rate limits on signing in, claiming the copy and recovering access, plus a per-token request limit on MCP.

**Vault (zero knowledge)**

```
master password ──Argon2id (64 MiB, 3 passes, random salt)──► KEK ─┐
recovery key (160 bits) ──HKDF-SHA256──────────────────────► RKEK ─┴─ AES-256-GCM wraps the vault key (256 bits)
vault key ── AES-256-GCM, associated data = user + item id ──► encrypted items
```

- All encryption happens in the browser (WebCrypto, with Argon2id in a Web Worker). The server stores only the key derivation parameters and `v1.<iv>.<ciphertext>` envelopes. Even titles are encrypted.
- The vault key lives only in memory, as a non-extractable `CryptoKey`: it's discarded when you lock the vault, after a period of inactivity (1–60 min) or when you reload the page.
- AES-GCM associated data keeps anyone with access to the database from swapping items between users or entries.
- When you copy a password, a note or a code, the clipboard is cleared after 30 seconds, unless you've copied something else since. Browsers only allow it while the tab is in front (Firefox and Safari, only right after a click): otherwise, when you come back, Orqevio offers to clear it with one click. The password generator uses unbiased cryptographic randomness.
- Changing your master password only rewraps the vault key: items aren't re-encrypted. The recovery key lets you choose a new master password. Without either of them, your data can't be recovered, by design.
- The `/api/vault/*` routes reject any request that carries an agent or OAuth token (`Authorization: Bearer …`) before reading any data, and the MCP server has no vault tools. Other credentials, such as those of a reverse proxy that asks for a password, leave the request to your session.

**Agents**
- Each token belongs to a single workspace and has permissions per area, for tasks and for docs: no access, read, or read and write. It reaches all of the workspace's projects, or only those you choose. It's shown only once, and only its hash is stored.
- Each agent sees only the tools its token allows. With **Can delete and move**, which you can turn on or off for each token and connection, an agent deletes what it can write and moves cards to another board and files to another card or page. What it deletes goes to the **trash**, which only people see, restore or empty, and you can undo any of its changes from the history.
- No agent can empty the trash, delete anything for good, delete a workspace or the account, or touch the tokens, the settings or the vault.
- Every action is logged with its author (a person or an agent) and shows up in the app. You can revoke a token instantly, and make tokens expire after 30, 90 or 365 days.
- Apps connected with OAuth get the permissions you choose on the consent screen. That screen shows where you'll be sent back to and whether the app's identity is published or self-declared. Nothing is ever sent to an address the app hasn't registered.

## Getting started

### With Docker (recommended for production)

```bash
cp .env.example .env
```

Edit `.env`: set `APP_URL` to your public URL (for example, `https://orqevio.your-domain.com`) and, if you like, a `SETUP_CODE` of your own (see [Accessing your copy](#accessing-your-copy)).

```bash
docker compose up -d
```

This runs the published image (`ghcr.io/hsylabs/orqevio`, for amd64 and arm64). To pin a version, add `ORQEVIO_VERSION=1.0.0` to `.env`. Until the first release is out, or if you'd rather build the image yourself from this repository:

```bash
docker compose -f docker-compose.yml -f docker-compose.build.yml up -d --build
```

The app listens on port 3000 and applies its migrations on startup. Put it behind a reverse proxy with HTTPS (Caddy, Nginx, Traefik) and, if you do, add `TRUST_PROXY=true` (or the number of proxies in front, such as `2` for a CDN plus Nginx). The proxy may also ask for a password (HTTP basic auth). Agents send their own `Authorization: Bearer` header, with a token Orqevio checks itself: if you connect any, let requests carrying one through without the password, and also `/mcp`, `/oauth/` and `/.well-known/`, which OAuth clients reach before they have a token. Let the live updates (`/api/workspaces/…/live`) through too: Safari does not send the password when it opens them, and Orqevio checks the session itself. [`apps/web/e2e/proxy/nginx.conf`](apps/web/e2e/proxy/nginx.conf) does all this with Nginx. The SQLite database and the attachments are stored in the `orqevio-data` volume.

**Backups.** Your copy backs itself up every day: the database and the attachments, as they are, in the `backups` folder of the volume (`/data/backups`). It keeps the 7 newest daily backups, the 7 newest you made with **Back up now** and the one it made before the last restore. **Settings → Backups** lists them, makes one on the spot with **Back up now**, and restores any of them after you type your access key. Before restoring, it backs up the copy as it is, so you can go back. To keep the backups off the server too, copy them out from time to time, or set `BACKUP_DIR` to a folder you mount from another disk:

```bash
docker compose cp app:/data/backups ./orqevio-backups
```

On a new server, a backup comes back the same way: put the folder in the new copy's volume (or mount it as `BACKUP_DIR`), claim the copy and restore it from **Settings → Backups**. `BACKUPS=off` turns them off.

The backups folder must be the app's to read and write: the app runs as the user `orqevio` of the image (uid 100). A folder you mount needs `sudo chown -R 100:101 <folder>` on the server; what `docker compose cp` copies into the volume is left to root, so give it back with `docker compose run --rm --user root app chown -R orqevio:orqevio /data/backups`. If the folder isn't the app's, read-only or full, the log says so when the app starts, and **Settings → Backups** says why and what to do.

Restoring checks every attachment the backup needs as it puts it back, and changes nothing until they are all right: one that is gone, cut short or not what it was when kept is named, and you choose to restore without it or to keep the copy as it is.

**Export.** **Settings → Export your data** downloads a ZIP you can read without Orqevio: each workspace's tasks in JSON, its documents in Markdown and the attachments, with the links between them pointing at the files. However big it gets: past 4 GiB or 65,535 files it is a ZIP64, which 7-Zip, unzip and bsdtar open. The vault has its own encrypted export.

**Backups by hand.** With the app running, make a live backup of the database, then copy it out of the container together with the attachments, in the `uploads` folder:

```bash
docker compose exec app node dist/cli.js backup /data/backup.db
docker compose cp app:/data/backup.db ./orqevio-backup.db
docker compose cp app:/data/uploads ./orqevio-uploads
```

To restore it, stop the app, copy both back in and let Orqevio put the database in place. It refuses while the app is running, as what the app wrote from then on would be lost. It keeps the database it replaces as `orqevio.db.before-restore`, and gives the files back to the app's user:

```bash
docker compose stop app
docker compose cp ./orqevio-backup.db app:/data/restore.db
docker compose cp ./orqevio-uploads/. app:/data/uploads
docker compose run --rm --user root app node dist/cli.js restore /data/restore.db
docker compose start app
```

On a new server, run `docker compose up -d` once first, so the container and its volume exist. You can also copy the whole `orqevio-data` volume while the app is stopped. Without Docker, `pnpm cli backup <file>` makes the same backup and, with the server stopped, `pnpm cli restore <file>` puts it back; the attachments are in the `uploads` folder of `DATA_DIR`.

### On Cloudflare (with one command)

Your copy lives in your own Cloudflare account: a Worker with the web app, the API and MCP, a Durable Object with its SQLite database and an R2 bucket for attachments. You need a Cloudflare account (the free plan is enough) and Node 22.12 or later.

**Before your first install, enable R2** in the Cloudflare dashboard, under [R2 → Overview](https://dash.cloudflare.com/?to=/:account/r2/overview). The included usage is free (10 GB of storage a month), although Cloudflare may ask for a payment method. If R2 isn't enabled, the installer stops before deploying and tells you.

```bash
npx create-orqevio
```

The installer:

1. Opens your browser so you can sign in to Cloudflare (Wrangler's official sign-in). If it doesn't open, open the link the installer shows. On Windows, the installer opens it itself, through Explorer: some antivirus programs (Norton, for example) block the encoded PowerShell command Wrangler uses to open the browser. If signing in still fails, sign in on its own with `npx wrangler login --browser=false` and run the installer again.
2. Asks you for a name for the copy (`orqevio` by default), which becomes part of its address.
3. Deploys the copy and creates its two R2 buckets: one for attachments and one for backups (`<name>-backups`).
4. Shows you its address (`https://orqevio.<your-subdomain>.workers.dev`) and a randomly generated, single-use **setup code**.

Open the address and enter the code and your name: Orqevio gives you your access key. From then on, the code no longer works.

```bash
npx create-orqevio@latest update
```

Updates your copy to the latest version. Your data, your access key and your vault are kept.

```bash
npx create-orqevio@latest recover
```

If you lose your access key, this generates a new code. Use it in **Lost your key?** on the sign-in screen.

```bash
npx create-orqevio@latest uninstall
```

Deletes your copy and everything in it, in one step, after you type its name: see [Uninstalling](#uninstalling).

- **Several copies:** add `--name <name>` to any of these commands.
- **Several Cloudflare accounts:** the installer asks which one to use; you can also pass it with `--account <id>` or `CLOUDFLARE_ACCOUNT_ID`.
- **Language:** the installer speaks your terminal's language; pick another with `--lang <code>` (`en`, `es`, `fr`, `pt`, `it`, `de`, `nl`, `pl`, `sv`, `ru`, `tr`, `id`, `vi`, `ar`, `hi`, `th`, `ja`, `ko`, `zh-Hans` or `zh-Hant`).
- **Backups:** your copy backs itself up every day to its backups bucket, and keeps the 7 newest daily backups, the 7 newest made by hand and the one made before the last restore. **Settings → Backups** lists them, makes one on the spot and restores any of them; **Settings → Export your data** downloads everything as a readable ZIP. Copies installed before 1.2.0 get the bucket with their next update, and make their first backup within the hour. A copy installed again with the same name finds the backups of the one before, if you kept them when uninstalling, and can restore them from **Settings → Backups**.
- **Your settings are kept:** the variables you set in the Cloudflare dashboard (`APP_URL`, `MAX_UPLOAD_MB`) survive updates.
- **Privacy:** the installer turns off Wrangler's anonymous telemetry, unless you turned it on yourself.
- **What it does, exactly:**
  - Wrangler works in a private temporary folder, never in the folder you're in.
  - The setup code is uploaded as a Worker secret, and the folder is deleted when the installer finishes, even if you interrupt it.
- **From the repository:** to try changes that aren't published on npm yet, run the installer from a checkout:

```bash
pnpm install
```

```bash
pnpm build:cloudflare
```

```bash
node packages/create-orqevio/dist/cli.js
```

**With the button (alternative).** If you'd rather keep your copy in a GitHub or GitLab repository of your own:

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/hsylabs/orqevio/tree/main/templates/cloudflare)

Cloudflare creates a small repository in your GitHub or GitLab account (the `templates/cloudflare` template), asks you for the setup code (`SETUP_CODE`) and deploys the copy. After that:
- **Deployments:** every change to that repository deploys automatically.
- **Updates:** Dependabot proposes new versions of Orqevio in a pull request; when you merge it, your copy updates.
- **If you lose your access key:** change the `SETUP_CODE` secret in the Cloudflare dashboard and use **Lost your key?**.

You end up with the same copy as with the command.

Cloudflare's free plan is enough for personal use (limits as of November 2026):

| Resource | Free plan |
| --- | --- |
| Requests (Worker and Durable Object) | 100,000 a day |
| CPU | 10 ms per request; normal use and MCP stay at 1–5 ms |
| Durable Object duration | 13,000 GB-s a day; while nobody is using the copy, it hibernates and doesn't count |
| Database (Durable Object SQLite) | 1 GB per copy (5 GB in total per account) |
| Attachments (R2) | 10 GB and 1 million writes a month |

**Notes**
- **`SETUP_CODE` is required on Cloudflare.** The Durable Object restarts often, so a code generated in memory wouldn't work. The installer creates one for you; without it, the deployment fails.
- **Your domain.** By default, the app accepts whatever origin it's visited from. If you use a custom domain and want to pin it, set `APP_URL` as a Worker variable.
- **Try it locally without an account:** create `apps/server/.dev.vars` with `SETUP_CODE=...` and run `pnpm --filter @orqevio/server dev:worker`. Your copy runs at `http://localhost:8787`.
- **By hand, without the installer:** from `apps/server`, after `pnpm build`, run `npx wrangler deploy --secrets-file <file>`, with a file outside the repository that contains `SETUP_CODE=...`. Wrangler creates the R2 bucket if it doesn't exist.

### Locally, for development

Requirements: Node 22.12 or later and pnpm 10. You don't need an external database: SQLite comes with the server (`better-sqlite3` compiles on install if there's no prebuilt binary for your system).

```bash
pnpm install
```

```bash
cp .env.example .env
```

In `.env`, use `APP_URL=http://localhost:5173,http://localhost:3000`. Development data is stored in `apps/server/data/`.

```bash
pnpm dev
```

Open `http://localhost:5173`. Vite forwards `/api` and `/mcp` to the server on port 3000.

### Production build without Docker

```bash
pnpm build
```

```bash
pnpm start
```

### Accessing your copy

1. **The first time.** Open your copy's URL and enter the setup code and your name:
   - If you set `SETUP_CODE`, it's that value. Use at least 12 letters A–Z or digits: other characters (accents, other alphabets, symbols) don't count, and with fewer the copy refuses to be claimed or recovered.
   - If you didn't, the server generates one on startup and prints it in its log (`docker compose logs app`). It works until the copy is claimed or the server restarts.
   - On Cloudflare, the installer gives it to you.
2. **Your access key.** Orqevio generates a random 160-bit key and shows it **only once**. Save it in your password manager: it's all you need to sign in from any device. When you type it, case and hyphens don't matter.
3. **Changing it.** In **Settings → Access key** you can generate a new one; your other sessions are signed out.

If you lose your access key, whoever manages the copy can generate a new one (on Cloudflare, with `npx create-orqevio@latest recover`):

```bash
docker compose exec app node dist/cli.js reset-access
```

Without Docker, from the repository folder (it uses the same data folder and `.env` as `pnpm start` and `pnpm dev`):

```bash
pnpm cli reset-access
```

You can also set a new `SETUP_CODE`, restart the copy and use **Lost your key?** on the sign-in screen. Either way, all sessions are signed out.

**Your agents.** Recovering access asks why. With **I lost my key**, your agents (tokens and OAuth connectors such as Claude) keep their access, and the screen lists them so you can revoke any you don't recognize. With **Someone else may have it**, every agent is disconnected, including authorization codes not yet exchanged: whoever had the key may have connected one of their own. With the CLI, add `--revoke-agents` to `reset-access` for the same.

`status` (`docker compose exec app node dist/cli.js status`, or `pnpm cli status` without Docker) shows whether the copy has been claimed, and by whom. None of this affects the vault: the server never knows its master password.

### As an app

Your copy can be installed as an app on a phone, a tablet or a computer, with its own icon and window. It still needs to reach your copy, and it is updated with it. Your copy must be served over HTTPS.

- **iPhone and iPad:** open your copy in Safari, tap **Share** and choose **Add to Home Screen**.
- **Android:** open your copy in Chrome, open the ⋮ menu and choose **Install and create shortcut** → **Install** (or **Add to Home screen**).
- **Computer:** in Chrome or Edge, use the install icon in the address bar; in Safari on a Mac, **File → Add to Dock**.

The first time, it may ask for your access key again.

## Updates

Every release has a version number and release notes (`CHANGELOG.md` and the GitHub releases), and it's published to npm and as a Docker image at the same time. On startup, each copy applies its migrations. Migrations are always backward compatible and are never changed once published; a test makes sure of it.

| Installation | How to update | What's kept |
| --- | --- | --- |
| Command (Cloudflare) | `npx create-orqevio@latest update` | Data, access key, vault and dashboard variables |
| Button (Cloudflare) | Merge the Dependabot pull request in your repository | The same |
| Docker | `docker compose pull` and `docker compose up -d` | The `orqevio-data` volume |
| From source | `git pull`, `pnpm install`, `pnpm build` and restart | The `DATA_DIR` folder |

**In-app notice.** **Settings → This copy** shows your version and, when a new one comes out, how to update based on how you installed your copy; the user menu flags it with a dot.
- **What it checks:** your copy's server asks `registry.npmjs.org` for the latest published version of `create-orqevio`, at most every 12 hours and only while you're using the app. It stores the answer, so restarting doesn't trigger extra requests.
- **What it sends:** a GET request with none of your data.
- **Turning it off:** set `UPDATE_CHECK=off`. Only the owner sees the notice, never agents.

## Uninstalling

First, take what you want to keep: **Settings → Export your data** downloads a ZIP, and the vault has its own encrypted export.

**Settings → Uninstall Orqevio** deletes everything for good: workspaces, documents, attachments, the vault, agents and sessions. You confirm with your access key and by typing the copy's name. From then on, the copy only shows how to remove what's left, which depends on how you installed it:

| Installation | What's left, and how to remove it |
| --- | --- |
| Command (Cloudflare) | The Worker and its R2 buckets: `npx create-orqevio@latest uninstall` (with `--name <name>` if it isn't `orqevio`) |
| Button (Cloudflare) | The Worker, its R2 buckets, the repository and the build token: [in this order](#copies-installed-with-the-button) |
| Docker | The containers and the `orqevio-data` volume: `docker compose down -v`; then the folder where you installed it. By default that volume holds the backups too: to keep them, first run `docker compose cp app:/data/backups ../orqevio-backups`, which puts them outside that folder. If you changed `BACKUP_DIR`, copy that folder instead, unless it is a folder of your server that you mounted into the container |
| From source | The `DATA_DIR` folder, once the server is stopped |

### Copies installed with the button

1. In your copy, **Settings → Uninstall Orqevio**: it deletes your data and attachments, and lets you keep or delete the backups. It then shows what is left, with the names of its Worker and buckets.
2. In Cloudflare, delete the Worker: **Workers & Pages → your Worker → Settings → Delete**.
3. Delete the two R2 buckets that screen names, for attachments and for backups: **R2 → bucket → Settings → Delete Bucket**. A bucket has to be empty first (**Empty Bucket**, in the same place). Keep the backups one if you may install a copy again and restore them.
4. In GitHub or GitLab, delete the repository the button created.
5. In Cloudflare, **My Profile → API Tokens**: delete its build token, if nothing else uses it.

### Copies installed with the command

**In one step.** `npx create-orqevio@latest uninstall` does both steps from your computer, without going through the app:
- It asks whether to delete the backups too: unless you answer yes, their bucket is kept.
- It asks you to type the copy's name.
- It deletes the bucket and, after it, the Worker with all its data.
- Cloudflare only deletes empty buckets. If yours still holds attachments, the installer asks for your copy's address and has the copy delete its data first, as the button does. It authorizes the copy from your Cloudflare account with a one-time token (a Worker secret that expires in 15 minutes), so your access key isn't needed, and a copy in another account, even one with the same name, can't be erased by mistake.
- If you'd rather not, leave the answer blank: nothing is deleted, and it tells you the other ways to empty the bucket (from the app, or with **Empty Bucket** in the dashboard).

## Connecting agents over MCP

There are two ways to connect a client: with OAuth, with nothing to copy, or with a token you create in the app.

### With OAuth (Claude on the web, desktop and mobile)

Clients that support MCP's OAuth authorization only need the address `https://your-domain/mcp`. In Claude, add a **custom connector** with that address. When you connect, your copy shows a consent screen where you choose the workspace, the permissions and the projects, just like when you create a token. The connection shows up in **Agents**, and you can revoke it whenever you like.

- **Authorization.** It follows the MCP authorization specification (revision 2026-07-28): OAuth 2.1 with `S256` PKCE, protected resource metadata (RFC 9728), authorization server metadata (RFC 8414), resource indicators (RFC 8707) and the `iss` response parameter (RFC 9207).
- **Client registration.** Clients identify themselves with a Client ID Metadata Document, an `https` URL that your copy fetches without following redirects. They can also use Dynamic Client Registration (RFC 7591), which stores nothing: the `client_id` carries the client's redirect URIs, signed.
- **Tokens.** Only public clients are supported. The access token lasts one hour and is only valid for `/mcp`, never for the REST API or the vault. The refresh token is single-use: if someone presents one that was already used, or reuses an authorization code, the connection is revoked. A connection that goes unused for 30 days expires.
- **Requirement.** Claude connectors connect from Anthropic's servers, so your copy must be reachable from the internet over HTTPS. A copy on Cloudflare already is.

### With a token

1. In Orqevio, go to **Agents → Connect an agent**, choose the permissions, the projects and when the token expires, and copy it.
2. Paste the configuration the app gives you. Examples:

**Claude Code**

```bash
claude mcp add --transport http orqevio https://your-domain/mcp --header "Authorization: Bearer orq_…"
```

**Cursor** (`~/.cursor/mcp.json`) and **VS Code** (`.vscode/mcp.json`, with `"servers"` and `"type": "http"`)

```json
{ "mcpServers": { "orqevio": { "url": "https://your-domain/mcp", "headers": { "Authorization": "Bearer orq_…" } } } }
```

**Claude Desktop** (through the `mcp-remote` bridge, which needs Node.js)

```json
{
  "mcpServers": {
    "orqevio": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "https://your-domain/mcp", "--header", "Authorization:${ORQEVIO_AUTH}"],
      "env": { "ORQEVIO_AUTH": "Bearer orq_…" }
    }
  }
}
```

**Which projects.** An access reaches **all** the workspace's projects, those created later included, or **only some** that you choose, like a fine-grained token on GitHub. A limited access finds, reads and changes nothing outside them, over MCP or the REST API, and can't move anything out of them. Whether it **can create projects** is a separate choice; one it creates joins its list. Change either at any time in **Agents**.

**Available tools** (each token sees only the ones it allows):

| Permission | Tools |
| --- | --- |
| Any read permission | `list_projects`, `search`, `read_attachment` (text files as text, images as images) |
| Tasks · read | `get_board`, `get_card` (with its latest ten comments; both say whether each card is `completed`), `list_comments` |
| Tasks · write | `create_card`, `update_card` (`base_version` required to change the description; `completed` ticks a card off or back), `move_card`, `archive_card`, `create_board`, `create_column`, `update_column`, `create_label`, `create_checklist`, `add_checklist_items`, `update_checklist_item` (also its place in its checklist), `add_comment`, `update_comment` (only the comments written with its own access) |
| Docs · read | `list_pages`, `read_page` |
| Docs · write | `create_page`, `update_page` (title, icon and content: replace with the required `base_version`, or append to the end), `move_page` (within its project; to another one with **Can delete and move**) |
| Read and write on both areas | `link_card_to_page` |
| Write on either area | `create_project` if it can create projects (a palette color or `#rrggbb`; renaming projects stays in the app), `upload_attachment` (text or base64, up to 5 MB), `rename_attachment` |
| **Can delete and move**, with write on tasks | `delete_card`, `delete_board`, `delete_column`, `delete_label`, `delete_checklist`, `delete_checklist_item`, `delete_comment` (only the comments written with its own access), `move_card` to another board (the card loses the old board's labels), and `move_board` to another project |
| **Can delete and move**, with write on docs | `delete_page` |
| **Can delete and move**, with write on either area | `delete_attachment`, `move_attachment`; `unlink_card_from_page` with read on both areas; `delete_project` with write on both |

The tools that delete are marked as destructive, so clients such as Claude can ask you first. Tokens and connections created before 1.1.0 don't have **Can delete and move** until you turn it on in **Agents**.

The endpoint is stateless MCP Streamable HTTP (`POST /mcp`). The REST API also accepts tokens created in the app, with the same permissions. The trash, undoing from the history, the activity feed, the account, tokens and the vault require a browser session. OAuth tokens are only valid for `/mcp`.

## Testing

```bash
pnpm typecheck
```

```bash
pnpm test
```

`pnpm test` runs the unit tests (vault cryptography, the password generator and links) and the server's integration tests against a real SQLite database (signing in with the setup code and the access key, CSRF, isolation between workspaces, per-token permissions, the vault being out of reach for tokens, the MCP tools with the official client, and real time). Each test file creates its own copy in a temporary folder and deletes it when it's done.

End-to-end tests run with Playwright, against the production server running on an **empty** database, with the same `SETUP_CODE` on the server and in the tests (`e2e-setup-code-1234` by default):

```bash
SETUP_CODE=e2e-setup-code-1234 pnpm test:e2e
```

The same suite runs against the Cloudflare runtime locally (`pnpm --filter @orqevio/server dev:worker`, with the same code in `apps/server/.dev.vars`). CI runs it against the bundle the installer deploys:

```bash
E2E_BASE_URL=http://127.0.0.1:8787 SETUP_CODE=e2e-setup-code-1234 pnpm test:e2e
```

CI runs both, and also repeats the suite against the Node server in Firefox and WebKit (Safari's engine), each with a fresh copy, and against the Docker image, directly and behind a proxy that asks for a password. Together they take about an hour of runner time on each run, so they run on pull requests into `main` and when started by hand (Actions → CI → Run workflow). Pull requests into `develop` and pushes to `develop` and `main` run the typecheck, `pnpm test` and the build. Locally, install the browser and pick it with `E2E_BROWSER`, again against a freshly created copy:

```bash
pnpm --filter @orqevio/web exec playwright install firefox
```

```bash
E2E_BROWSER=firefox SETUP_CODE=e2e-setup-code-1234 pnpm test:e2e
```

The tests first claim the copy through the interface and try the access key. Then they cover changing the key in Settings, the board (including dragging with the mouse and with the keyboard), documents that reference tasks, pasting an image into a document and attaching files to a card, the full vault lifecycle (including recovery), an MCP agent working live on the board, an agent reorganising a project that the person then undoes, and a client that connects with OAuth through the consent screen. They fail if any error shows up in the browser console.

## Configuration

| Variable | Default | Description |
| --- | --- | --- |
| `APP_URL` | `http://localhost:3000` | Public origins, full addresses separated by commas. The first one decides: with `https://`, it turns on `Secure` cookies and HSTS. |
| `PORT` / `HOST` | `3000` / `0.0.0.0` | Address to listen on. With Docker Compose, `PORT` is the port on your machine, and the container always listens on 3000. |
| `DATA_DIR` | `./data` | Data folder: the SQLite database (`orqevio.db`) and attachments (`uploads/`). In Docker, it is the `orqevio-data` volume. |
| `DATABASE_PATH` | `DATA_DIR/orqevio.db` | Path to the SQLite file, if you want to keep it apart from the attachments (from source only). |
| `MAX_UPLOAD_MB` | `20` | Maximum size per file, in megabytes: a number such as `20` or `2.5`, without units. Set otherwise, the copy doesn't start and says why; on Cloudflare, it keeps 20 and says so in the Worker's log. |
| `BACKUP_DIR` | `DATA_DIR/backups` | Where the daily backups go. Set it to a folder on another disk to keep them apart from the data. |
| `BACKUPS` | `on` | `off` turns the daily backups off. |
| `TRUST_PROXY` | `false` | Behind a reverse proxy, `true`, or the number of proxies in front. The visitor's address for the limits on failed attempts is then the one the proxy adds at the end of `X-Forwarded-For`, never what the visitor sent. |
| `SECURE_COOKIES` | based on `APP_URL` | Forces `Secure` cookies. |
| `SETUP_CODE` | generated on startup | Code to claim the copy the first time. Changing it lets you recover access. |
| `UPDATE_CHECK` | `on` | Asks `registry.npmjs.org` for new versions so the app can let you know. `off` turns it off. |

On Cloudflare, only `SETUP_CODE` (a required secret), `APP_URL` (optional; defaults to the origin of each visit), `MAX_UPLOAD_MB` and `UPDATE_CHECK` are used. The rest doesn't apply: the data lives in the Durable Object and in R2.

## Known limitations

- **One user per workspace.** The data model already supports members and roles, but there are no invitations and you can't assign cards to people: the product is designed for you and your agents.
- **No simultaneous co-editing.** There's no CRDT-style real-time collaborative editing; conflicts are detected by version and resolved explicitly.
- **OAuth for public clients only.** Confidential clients (`client_secret_*`, `private_key_jwt`) and the `client_credentials` flow aren't supported; the usual MCP clients, Claude connectors included, are public.
- **One process per copy.** SQLite, attachments on disk and in-memory real time assume a single server instance per copy, which is Orqevio's model (one copy per person).
- **No migration from PostgreSQL.** Earlier development versions used PostgreSQL; there's no tool to move that data to SQLite.
- **One person per copy.** There's no sign-up or email; if you lose your access key, you recover access from the server (with the CLI or a new `SETUP_CODE`).
- **Personal vault.** It isn't shared between people. It imports browser CSV exports and Bitwarden's formats; it can't read those of other password managers (1Password, KeePass…) unless you convert them to one of these first.
- **External images.** Images in documents that point to other domains load from where they're hosted.
- **Modern browsers, and a secure connection for the vault.** The app is tested in Chromium, Firefox and WebKit (Safari's engine). The vault needs WebCrypto, Web Workers and WebAssembly, and browsers only offer WebCrypto over HTTPS or on `localhost`: if you open your copy over `http://` from another address (for example, its IP on your local network), the vault explains why it can't open, and the rest of the app keeps working.

## Repository layout

```
apps/server/src
  services/   domain logic and permissions (shared by REST and MCP)
  http/       REST routes, session middleware, CSRF and vault isolation
  mcp/        MCP server and HTTP transport
  db/         Drizzle schema and migrations (apps/server/drizzle)
  node/       Node entry point: static files and WebSocket
  worker/     Cloudflare entry point: Worker, Durable Object, R2 and embedded migrations
apps/web/src
  features/   shell, home, projects, boards, docs, vault, agents, settings
  components/ design system (buttons, dialogs, menus, editor…)
  lib/        API client, queries, real time and formatting
packages/shared/src  schemas, permissions, types and link helpers
packages/orqevio     the package deployed to Cloudflare (Worker, web app and base configuration)
packages/create-orqevio  the installer: npx create-orqevio (install, update, recover, uninstall)
templates/cloudflare the "Deploy to Cloudflare" button template (generated wrangler.jsonc and package.json)
apps/site            the public website, orqevio.com: static pages with no cookies or analytics
```

**The public website.** `pnpm --filter @orqevio/site build` builds `apps/site/dist` with the pages and the same fonts as the app, served from the site itself. `pnpm --filter @orqevio/site preview` serves it locally with Wrangler. It's published to `orqevio.com` with Workers Builds from `main`; the setup is in the "Web pública" section of [RELEASING.md](RELEASING.md) (in Spanish). Its tests check the links, the fonts, the security headers, and that the install guide in every language says the same as this README.

## No warranty

Orqevio is provided as is, without warranty of any kind, as its [license](LICENSE.md) says. You host and run your own copy, so its data is in your hands:

- **Keep your backups somewhere else too.** Your copy backs itself up every day, but on the same server or account: copy the backups out from time to time, or download a ZIP from **Settings → Export your data** (see [With Docker](#with-docker-recommended-for-production) and [On Cloudflare](#on-cloudflare-with-one-command)).
- **Export your vault** from time to time, encrypted with your master password.
- **Keep your access key and your vault's recovery key safe.** No one can open your vault without its master password or its recovery key, not even us.

## License

Orqevio is released under the [Functional Source License 1.1, ALv2 Future License](LICENSE.md) (`FSL-1.1-ALv2`). You can use it, change it and host your copy, at work too. The only thing it doesn't allow is offering it as a commercial product or service that competes with Orqevio. Each version becomes Apache 2.0 two years after its release.
