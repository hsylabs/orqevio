import { randomBytes } from 'node:crypto'
import { rmSync } from 'node:fs'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { createInterface } from 'node:readline/promises'
import { parseArgs } from 'node:util'
import { readFileSync } from 'node:fs'
import { DEFAULT_NAME, type BaseConfig, backupBucketName, bucketName, copyConfig, isValidName, loadOrqevio } from './config'
import { parseJsonc } from './jsonc'
import { CATALOGS, LANGUAGES, type Language, type Messages, detectLanguage, languageOf } from './messages'
import { generateSetupCode } from './setup-code'
import { openOnWindows } from './browser'
import { copyOrigin, emptyCopy } from './copy'
import { deployedUrls, runWrangler } from './wrangler'

export interface Io {
  out(text: string): void
  err(text: string): void
  /** Asks a question; missing when there is no terminal to answer it. */
  ask?: (question: string) => Promise<string>
}

type Command = 'install' | 'update' | 'recover' | 'uninstall' | 'config' | 'deploy-repo'

const MIN_NODE = [22, 12] as const

export interface Deps {
  /** The `orqevio` package to deploy (tests pass their own). */
  orqevio?: ReturnType<typeof loadOrqevio>
  /** The language of the messages; by default the terminal's (see detectLanguage). */
  language?: Language
  /** The operating system (tests pass their own). */
  platform?: NodeJS.Platform
  /** How a link is opened on Windows (tests pass their own). */
  openOnWindows?: (url: string) => void
  /** How the installer reaches a copy over HTTP (tests pass their own). */
  fetch?: typeof fetch
  /**
   * How uninstall waits for a copy to receive its authorization: every `fastMs` at first,
   * then every `slowMs` (so the copy can go idle and pick it up) until `timeoutMs`.
   */
  uninstallWait?: UninstallWait
}

interface UninstallWait {
  fastMs: number
  slowAfterMs: number
  slowMs: number
  timeoutMs: number
}

// Cloudflare lets an active copy run its previous version for up to 5 minutes; a minute more for the margin.
const UNINSTALL_WAIT: UninstallWait = { fastMs: 3000, slowAfterMs: 30_000, slowMs: 15_000, timeoutMs: 6 * 60_000 }

/** Signs in without the installer, for when the browser never opens. */
export const MANUAL_SIGN_IN = 'npx wrangler login --browser=false'

const R2_DASHBOARD = 'https://dash.cloudflare.com/?to=/:account/r2/overview'

export async function main(argv: string[], io: Io = terminalIo(), deps: Deps = {}): Promise<number> {
  // An explicit --lang applies even to the errors found while reading the arguments.
  const asked = requestedLanguage(argv)
  let m = CATALOGS[(asked ? languageOf(asked) : null) ?? deps.language ?? detectLanguage()]
  let parsed: ReturnType<typeof parse>
  try {
    parsed = parse(argv, m)
  } catch (error) {
    io.err(`${(error as Error).message}\n\n${m.help(DEFAULT_NAME)}`)
    return 2
  }
  const { command, name: givenName, account: givenAccount, help, version, dryRun, lang } = parsed
  if (lang !== undefined) {
    const language = languageOf(lang)
    if (!language) {
      io.err(m.unknownLanguage(lang, LANGUAGES.join(', ')))
      return 2
    }
    m = CATALOGS[language]
  }
  if (help) {
    io.out(m.help(DEFAULT_NAME))
    return 0
  }
  const orqevio = deps.orqevio ?? loadOrqevio()
  if (version) {
    io.out(orqevio.version)
    return 0
  }
  const [major = 0, minor = 0] = process.versions.node.split('.').map(Number)
  if (major < MIN_NODE[0] || (major === MIN_NODE[0] && minor < MIN_NODE[1])) {
    io.err(m.needsNode(MIN_NODE.join('.'), process.versions.node))
    return 1
  }

  if (command === 'deploy-repo') return deployRepo(orqevio, dryRun, io, m)

  let name = givenName ?? DEFAULT_NAME
  if (givenName === undefined && io.ask && command !== 'config') {
    name = (await io.ask(m.askName(DEFAULT_NAME))).trim() || DEFAULT_NAME
  }
  if (!isValidName(name)) {
    io.err(`${m.badName(name)} ${m.nameRule}`)
    return 2
  }

  if (command === 'config') {
    io.out(JSON.stringify(copyConfig(orqevio.base, orqevio.dir, name), null, 2))
    return 0
  }
  // Uninstalling asks for the copy's name to be typed: there must be someone to type it.
  if (command === 'uninstall' && !io.ask) {
    io.err(m.uninstallNeedsTerminal)
    return 1
  }

  io.out(`\n${m.heading(command, orqevio.version, name)}\n`)
  const accounts = await signIn(io, m, deps)
  if (!accounts) return 1
  const account = await chooseAccount(accounts, givenAccount ?? process.env.CLOUDFLARE_ACCOUNT_ID, io, m)
  if (!account) return 1
  // Every later call uses this account, so Wrangler never has to ask (it cannot while its output is captured).
  const env = { CLOUDFLARE_ACCOUNT_ID: account }

  const exists = await workerExists(name, env, io)
  if (exists === null) {
    io.err(m.accountUnreachable)
    return 1
  }
  if (command === 'uninstall') return uninstall(name, exists, env, io, m, deps)
  let mode = command
  if (command === 'install' && exists) {
    const answer = io.ask ? (await io.ask(`${m.askUpdate(name)} ${m.yesNo} `)).trim() : 'n'
    if (m.no.test(answer)) {
      io.err(m.nothingChanged)
      return 1
    }
    mode = 'update'
  }
  if ((mode === 'update' || mode === 'recover') && !exists) {
    io.err(m.copyNotFound(name, `npx create-orqevio${nameFlag(name)}`))
    return 1
  }
  if (mode === 'install' && !(await r2Enabled(env))) {
    io.err(m.r2Disabled(R2_DASHBOARD, `npx create-orqevio${nameFlag(name)}`))
    return 1
  }
  return mode === 'recover' ? recover(name, env, io, m) : deploy(mode === 'update' ? 'update' : 'install', name, orqevio, env, io, m)
}

/** The value of --lang, read before the arguments are parsed (they may be wrong). */
function requestedLanguage(argv: string[]) {
  for (const [i, arg] of argv.entries()) {
    if (arg === '--') break
    if (arg === '--lang') return argv[i + 1]?.trim().toLowerCase()
    if (arg.startsWith('--lang=')) return arg.slice('--lang='.length).trim().toLowerCase()
  }
  return undefined
}

const parseOptions = (argv: string[]) =>
  parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      name: { type: 'string' },
      account: { type: 'string' },
      lang: { type: 'string' },
      'dry-run': { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
      version: { type: 'boolean', short: 'v' },
    },
  })

/** Node's own messages for bad options are in English: say them in the user's language. */
function parseError(error: unknown, m: Messages) {
  const code = (error as { code?: string }).code
  const option = /'(--?[\w-]+)/.exec((error as Error).message)?.[1] ?? ''
  if (code === 'ERR_PARSE_ARGS_UNKNOWN_OPTION') return new Error(m.unknownOption(option))
  if (code === 'ERR_PARSE_ARGS_INVALID_OPTION_VALUE') return new Error(m.missingValue(option))
  return error
}

function parse(argv: string[], m: Messages) {
  let args: ReturnType<typeof parseOptions>
  try {
    args = parseOptions(argv)
  } catch (error) {
    throw parseError(error, m)
  }
  const { values, positionals } = args
  if (positionals.length > 1) throw new Error(m.extraArgument(positionals[1]!))
  const command = (positionals[0] ?? 'install') as Command
  if (!['install', 'update', 'recover', 'uninstall', 'config', 'deploy-repo'].includes(command)) throw new Error(m.unknownCommand(command))
  // Only deploy-repo can deploy without changing anything; anywhere else the flag would be ignored.
  if (values['dry-run'] && command !== 'deploy-repo') throw new Error(m.dryRunOnlyForDeployRepo)
  return {
    command,
    name: values.name,
    account: values.account,
    lang: values.lang?.trim().toLowerCase(),
    help: values.help ?? false,
    version: values.version ?? false,
    dryRun: values['dry-run'] ?? false,
  }
}

const nameFlag = (name: string) => (name === DEFAULT_NAME ? '' : ` --name ${name}`)

interface Account {
  id: string
  name: string
}

/** Signs in with Wrangler's own login when needed; returns the accounts this login can use. */
async function signIn(io: Io, m: Messages, deps: Deps): Promise<Account[] | null> {
  let accounts = await whoami()
  if (!accounts) {
    io.out(m.signInPrompt)
    if ((await login(deps)).code === 0) accounts = await whoami()
  }
  if (!accounts) io.err(m.signInFailed(MANUAL_SIGN_IN))
  return accounts
}

/**
 * Wrangler's login. On Windows, Wrangler only prints the link and the installer opens
 * it (see openOnWindows): the way Wrangler opens it there gets blocked by antivirus.
 */
function login(deps: Deps) {
  if ((deps.platform ?? process.platform) !== 'win32') return runWrangler(['login'])
  const open = deps.openOnWindows ?? openOnWindows
  let seen = ''
  let opened = false
  return runWrangler(['login', '--browser=false'], {
    onOutput: (text) => {
      if (opened) return
      seen += text
      // The whole link, up to the end of its line (output can arrive in pieces).
      const url = /Visit this link to authenticate: (https:\/\/\S+)\s/.exec(seen)?.[1]
      if (url) {
        opened = true
        open(url)
      }
    },
  })
}

async function whoami(): Promise<Account[] | null> {
  const { stdout } = await runWrangler(['whoami', '--json'], { capture: true })
  try {
    const info = JSON.parse(stdout.slice(stdout.indexOf('{'), stdout.lastIndexOf('}') + 1)) as { loggedIn?: boolean; accounts?: Account[] }
    return info.loggedIn === true ? (info.accounts ?? []) : null
  } catch {
    return null
  }
}

async function chooseAccount(accounts: Account[], wanted: string | undefined, io: Io, m: Messages): Promise<string | null> {
  if (wanted) {
    const match = accounts.find((a) => a.id === wanted || a.name === wanted)
    // An API token may not list its account: trust an explicit ID.
    if (match || !accounts.length) return match?.id ?? wanted
    io.err(m.noAccessToAccount(wanted, accountList(accounts)))
    return null
  }
  if (accounts.length === 1) return accounts[0]!.id
  if (!accounts.length) {
    io.err(m.noAccounts)
    return null
  }
  if (!io.ask) {
    io.err(m.chooseAccountWithFlag(accountList(accounts)))
    return null
  }
  io.out(m.severalAccounts(accounts.map((a, i) => `  ${i + 1}. ${a.name}`).join('\n')))
  for (;;) {
    const answer = (await io.ask(m.whichAccount(accounts.length))).trim()
    const index = Number(answer) - 1
    if (Number.isInteger(index) && accounts[index]) return accounts[index]!.id
    if (!answer) return null
  }
}

const accountList = (accounts: Account[]) => accounts.map((a) => `  ${a.name}: ${a.id}`).join('\n')

/** true or false, or null when the account could not be queried. */
async function workerExists(name: string, env: Record<string, string>, io?: Io): Promise<boolean | null> {
  const run = await runWrangler(['deployments', 'list', '--name', name, '--json'], { capture: true, env })
  if (run.code === 0) return true
  // Cloudflare's API answers 10007 for a Worker that does not exist.
  if (/\b10007\b/.test(run.stdout + run.stderr)) return false
  io?.err((run.stderr || run.stdout).trim())
  return null
}

/**
 * A new copy needs R2 for its attachments, and an account must subscribe to R2 in the
 * dashboard before it can create a bucket. Cloudflare answers 10042 (NotEntitled) until
 * then. Any other answer lets the deploy go ahead and report its own errors.
 */
async function r2Enabled(env: Record<string, string>) {
  const run = await runWrangler(['r2', 'bucket', 'list'], { capture: true, env })
  return !(run.code !== 0 && /\b10042\b/.test(run.stdout + run.stderr))
}

/** A private temporary folder for the generated configuration and the secrets file, removed even on Ctrl+C. */
async function withWorkspace<T>(work: (dir: string) => Promise<T>) {
  const dir = await mkdtemp(path.join(tmpdir(), 'create-orqevio-'))
  const cleanup = () => rmSync(dir, { recursive: true, force: true })
  const interrupted = () => {
    cleanup()
    process.exit(130)
  }
  process.once('SIGINT', interrupted)
  try {
    return await work(dir)
  } finally {
    process.off('SIGINT', interrupted)
    cleanup()
  }
}

async function deploy(mode: 'install' | 'update', name: string, orqevio: ReturnType<typeof loadOrqevio>, env: Record<string, string>, io: Io, m: Messages) {
  return withWorkspace(async (dir) => {
    const configFile = path.join(dir, 'wrangler.json')
    await writeFile(configFile, JSON.stringify(copyConfig(orqevio.base, orqevio.dir, name), null, 2))
    const args = ['deploy', '--config', configFile]
    let setupCode: string | null = null
    if (mode === 'install') {
      setupCode = generateSetupCode()
      const secretsFile = path.join(dir, 'secrets.env')
      await writeFile(secretsFile, `SETUP_CODE=${setupCode}\n`, { mode: 0o600 })
      args.push('--secrets-file', secretsFile)
    }
    const outputFile = path.join(dir, 'output.ndjson')
    const run = await runWrangler(args, { cwd: dir, env: { ...env, WRANGLER_OUTPUT_FILE_PATH: outputFile } })
    if (run.code !== 0) {
      io.err(m.deployFailed)
      return 1
    }
    const url = deployedUrls(outputFile).find((target) => target.startsWith('https://'))
    const where = url ?? m.workerAddress(name)
    if (mode === 'update') {
      io.out(m.updated(orqevio.version, where))
      return 0
    }
    io.out(
      m.installed({
        address: where,
        setupCode: setupCode!,
        updateCommand: `npx create-orqevio@latest update${nameFlag(name)}`,
        recoverCommand: `npx create-orqevio@latest recover${nameFlag(name)}`,
      }),
    )
    return 0
  })
}

/**
 * `deploy-repo`: the deploy command of a repository created with the "Deploy to
 * Cloudflare" button (templates/cloudflare), run by Workers Builds on every push.
 * The repository's wrangler.jsonc only provides the names chosen when it was
 * created; everything else (bindings, migrations, compatibility settings) comes
 * from the installed package, so updating the dependency is enough to pick up a
 * new migration. The setup code is a secret set when the repository was created.
 */
async function deployRepo(orqevio: ReturnType<typeof loadOrqevio>, dryRun: boolean, io: Io, m: Messages) {
  let repo: Partial<BaseConfig>
  try {
    repo = parseJsonc(readFileSync('wrangler.jsonc', 'utf8')) as Partial<BaseConfig>
  } catch (error) {
    io.err(m.cannotReadRepoConfig((error as Error).message))
    return 1
  }
  const name = typeof repo.name === 'string' ? repo.name : ''
  if (!isValidName(name)) {
    io.err(`${m.badRepoName(name)} ${m.nameRule}`)
    return 1
  }
  // The button lets each resource be renamed: the buckets are whichever the repository names.
  // A repository made before 1.2.0 names no backups bucket: it gets <name>-backups.
  const bucket = repo.r2_buckets?.find((b) => b.binding === 'UPLOADS')?.bucket_name
  const backupBucket = repo.r2_buckets?.find((b) => b.binding === 'BACKUPS')?.bucket_name
  const config = copyConfig(orqevio.base, orqevio.dir, name, 'button', bucket || undefined, backupBucket || undefined)
  return withWorkspace(async (dir) => {
    const configFile = path.join(dir, 'wrangler.json')
    await writeFile(configFile, JSON.stringify(config, null, 2))
    const args = ['deploy', '--config', configFile, ...(dryRun ? ['--dry-run', '--outdir', path.join(dir, 'out')] : [])]
    io.out(`Orqevio ${orqevio.version} → Worker ${name}`)
    const run = await runWrangler(args, { cwd: dir })
    return run.code === 0 ? 0 : 1
  })
}

async function recover(name: string, env: Record<string, string>, io: Io, m: Messages) {
  const setupCode = generateSetupCode()
  io.out(m.settingSetupCode)
  const failure = await putSecret(name, 'SETUP_CODE', setupCode, env)
  if (failure !== null) {
    io.err(failure)
    io.err(m.setupCodeFailed)
    return 1
  }
  io.out(m.recovered(setupCode))
  return 0
}

/**
 * Sets a secret of the copy's Worker so that the copy sees it within seconds. `wrangler secret put`
 * deploys with Cloudflare's default for Durable Objects, which lets an active copy keep running its
 * previous version, and so the previous secret, for up to 5 minutes. Instead, the secret goes into a
 * new version, deployed with the "immediate" code update. The value goes through stdin, never on the
 * command line. Null once deployed; otherwise what Wrangler said.
 */
async function putSecret(name: string, key: string, value: string, env: Record<string, string>): Promise<string | null> {
  const message = `create-orqevio: ${key}`
  const created = await runWrangler(['versions', 'secret', 'put', key, '--name', name, '--message', message], { input: value, env, capture: true })
  const output = `${created.stdout}${created.stderr}`
  const version = /Created version ([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i.exec(output)?.[1]
  if (created.code !== 0 || !version) return output.trim()
  const deployed = await runWrangler(
    ['versions', 'deploy', `${version}@100%`, '--name', name, '--yes', '--durable-objects-code-update-mode', 'immediate', '--message', message],
    { env, capture: true },
  )
  return deployed.code === 0 ? null : `${deployed.stdout}${deployed.stderr}`.trim()
}

/**
 * `uninstall`: deletes the copy's bucket, then its Worker, whose Durable Object holds
 * the rest of the data. Cloudflare only deletes an empty bucket, and Wrangler cannot
 * list or empty one: when it still holds attachments, the copy itself deletes them
 * (as Settings → Uninstall does), signed in with the access key the person types.
 * The Worker stays until its buckets are gone. The backups bucket goes only if the
 * person says so: kept, a copy installed again with the same name finds its backups.
 */
async function uninstall(name: string, workerFound: boolean, env: Record<string, string>, io: Io, m: Messages, deps: Deps) {
  const bucket = bucketName(name)
  const backups = backupBucketName(name)
  const bucketFound = await bucketExists(bucket, env)
  const backupsFound = await bucketExists(backups, env)
  if (!workerFound && bucketFound === false && backupsFound === false) {
    io.err(m.nothingToUninstall(name))
    return 1
  }
  io.out(m.uninstallWarning(name, bucket))
  // No unless the answer is yes: an uninstall by mistake can still be undone.
  const deleteBackups = backupsFound !== false && m.yes.test((await io.ask!(`${m.askDeleteBackups(backups)} ${m.noYes} `)).trim())
  if ((await io.ask!(m.askUninstallName(name))).trim() !== name) {
    io.err(m.nothingDeleted)
    return 1
  }
  const retryCommand = `npx create-orqevio@latest uninstall${nameFlag(name)}`
  const targets = [...(bucketFound !== false ? [bucket] : []), ...(deleteBackups ? [backups] : [])]
  const results = new Map<string, Awaited<ReturnType<typeof deleteBucket>>>()
  for (const target of targets) results.set(target, await deleteBucket(target, env, io))
  const full = () => targets.filter((target) => results.get(target) === 'not-empty')
  let emptied = false
  if (full().length && workerFound) {
    const message = full().includes(bucket) ? m.emptyingThroughCopy(bucket) : m.emptyingBackupsThroughCopy(backups)
    emptied = await emptyThroughCopy(name, message, env, io, m, deps, deleteBackups)
    if (emptied) for (const target of full()) results.set(target, await deleteBucket(target, env, io))
  }
  const notEmpty = results.get(bucket) === 'not-empty' ? m.bucketNotEmpty(bucket, retryCommand) : results.get(backups) === 'not-empty' ? m.backupsNotEmpty(backups, retryCommand) : null
  if (notEmpty) {
    io.err(notEmpty)
    // Only said when it is so: the other bucket may be gone already, or the copy empty.
    if (!emptied && ![...results.values()].includes('deleted')) io.err(m.nothingDeleted)
    return 1
  }
  if ([...results.values()].includes('failed')) {
    io.err(m.uninstallFailed)
    return 1
  }
  if (workerFound && (await runWrangler(['delete', '--name', name, '--force'], { env })).code !== 0) {
    io.err(m.uninstallFailed)
    return 1
  }
  io.out(m.uninstalled(name, 'npx wrangler logout'))
  if (backupsFound !== false && !deleteBackups) io.out(m.backupsKept(backups, `npx create-orqevio@latest${nameFlag(name)}`))
  return 0
}

/** Deletes the bucket; Cloudflare's R2 answers 10008 (BucketNotEmpty) and 10006 (NoSuchBucket). */
async function deleteBucket(bucket: string, env: Record<string, string>, io: Io): Promise<'deleted' | 'not-empty' | 'failed'> {
  const run = await runWrangler(['r2', 'bucket', 'delete', bucket], { capture: true, env })
  const output = run.stdout + run.stderr
  if (run.code === 0 || /\b10006\b/.test(output)) return 'deleted'
  if (/\b10008\b/.test(output)) return 'not-empty'
  io.err(output.trim())
  return 'failed'
}

/**
 * Has the copy delete its data and attachments. The installer proves it controls the account
 * by setting a one-time token as a secret of the Worker there, and the copy only uninstalls
 * with it: a copy at an address typed by mistake (another account, another name) refuses.
 * A blank answer stops without deleting anything. True once the copy is empty.
 */
async function emptyThroughCopy(name: string, message: string, env: Record<string, string>, io: Io, m: Messages, deps: Deps, deleteBackups: boolean) {
  const wait = deps.uninstallWait ?? UNINSTALL_WAIT
  io.out(message)
  for (let attempt = 0; attempt < 3; attempt++) {
    const address = (await io.ask!(m.askAddress(name))).trim()
    if (!address) return false
    const origin = copyOrigin(address)
    if (!origin) {
      io.err(m.badAddress(address))
      continue
    }
    // Expires on its own, in case the uninstall stops half-way and the copy stays.
    const token = `${Date.now() + 15 * 60_000}.${randomBytes(32).toString('base64url')}`
    const failure = await putSecret(name, 'ORQEVIO_UNINSTALL_TOKEN', token, env)
    if (failure !== null) {
      io.err(failure)
      io.err(m.uninstallFailed)
      return false
    }
    io.out(m.authorizingCopy)
    // The secret takes a few seconds to reach the copy: until then it answers not-authorized.
    const started = Date.now()
    let saidWaiting = false
    for (;;) {
      const result = await emptyCopy(origin, name, token, deps.fetch, deleteBackups)
      if (result.ok) {
        io.out(m.copyEmptied)
        return true
      }
      const elapsed = Date.now() - started
      // The copy allows few attempts an hour: it is waited for all the same, slowly, as the
      // version that brings it the secret starts counting from zero.
      if ((result.reason === 'not-authorized' || result.reason === 'throttled') && elapsed < wait.timeoutMs) {
        const slow = elapsed >= wait.slowAfterMs || result.reason === 'throttled'
        if (slow && !saidWaiting) {
          io.out(m.waitingForCopy(Math.ceil(wait.timeoutMs / 60_000)))
          saidWaiting = true
        }
        await new Promise((resolve) => setTimeout(resolve, slow ? wait.slowMs : wait.fastMs))
        continue
      }
      if (result.reason === 'not-authorized') io.err(m.notThisAccount(origin, name))
      else if (result.reason === 'too-old') io.err(m.copyTooOld(`npx create-orqevio@latest update${nameFlag(name)}`))
      else if (result.reason === 'unreachable' || result.reason === 'throttled') io.err(m.copyUnreachable(origin, result.detail ?? ''))
      else io.err(result.reason === 'other-copy' ? m.otherCopy(origin, result.detail ?? '', name) : m.notOrqevio(origin))
      if (result.reason === 'other-copy' || result.reason === 'not-orqevio') break
      return false
    }
  }
  return false
}

/** true or false, or null when the account could not say. */
async function bucketExists(bucket: string, env: Record<string, string>): Promise<boolean | null> {
  const run = await runWrangler(['r2', 'bucket', 'info', bucket, '--json'], { capture: true, env })
  if (run.code === 0) return true
  return /\b10006\b/.test(run.stdout + run.stderr) ? false : null
}

function terminalIo(): Io {
  return {
    out: (text) => process.stdout.write(`${text}\n`),
    err: (text) => process.stderr.write(`${text}\n`),
    ask: process.stdin.isTTY
      ? async (question) => {
          const rl = createInterface({ input: process.stdin, output: process.stdout })
          try {
            return await rl.question(question)
          } finally {
            rl.close()
          }
        }
      : undefined,
  }
}
