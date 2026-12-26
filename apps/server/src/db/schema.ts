import { sql } from 'drizzle-orm'
import { type AnySQLiteColumn, check, index, integer, primaryKey, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core'
import { HISTORY_KINDS, type HistoryMeta, TRASH_KINDS, type TrashContents } from '@orqevio/shared'

/**
 * SQLite schema. The same schema runs on a local file (Node/Docker) and in a
 * Cloudflare Durable Object. Identifiers are random UUIDs stored as text, and
 * timestamps are milliseconds since the epoch.
 *
 * Fractional-index `position` keys must sort by byte value: SQLite's default
 * BINARY collation does exactly that.
 */
const id = () => text('id').primaryKey().$defaultFn(() => crypto.randomUUID())
const timestamp = (name: string) => integer(name, { mode: 'timestamp_ms' })
const createdAt = () => timestamp('created_at').notNull().$defaultFn(() => new Date())
const updatedAt = () => timestamp('updated_at').notNull().$defaultFn(() => new Date())
const position = (name: string) => text(name)

// ── Identity ─────────────────────────────────────────────────────
export const users = sqliteTable('users', {
  id: id(),
  name: text('name').notNull(),
  theme: text('theme', { enum: ['system', 'light', 'dark'] }).notNull().default('system'),
  /** One of LOCALES: the app's language for this user, set when the copy is claimed and in Settings. */
  locale: text('locale').notNull().default('en'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
})

/**
 * A copy of Orqevio has a single owner. The row exists once the copy is claimed
 * with the setup code; the owner then opens it with the generated access key.
 */
export const instance = sqliteTable(
  'instance',
  {
    /** Always 1: the table holds at most one row. */
    id: integer('id').primaryKey().default(1),
    ownerId: text('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** SHA-256 of the normalised access key; the key itself is never stored. */
    accessKeyHash: text('access_key_hash').notNull(),
    /** SHA-256 of the setup code that claimed (or last recovered) the copy. */
    setupCodeHash: text('setup_code_hash').notNull(),
    claimedAt: timestamp('claimed_at').notNull().$defaultFn(() => new Date()),
    keyChangedAt: timestamp('key_changed_at').notNull().$defaultFn(() => new Date()),
  },
  (t) => [check('instance_single_row', sql`${t.id} = 1`)],
)

/**
 * Small facts about the copy itself that must survive restarts (and, on
 * Cloudflare, Durable Object hibernation), such as the last update check.
 */
export const copyState = sqliteTable('copy_state', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  updatedAt: updatedAt(),
})

export const sessions = sqliteTable(
  'sessions',
  {
    /** SHA-256 of the cookie token; the token itself is never stored. */
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    userAgent: text('user_agent'),
    createdAt: createdAt(),
    lastSeenAt: timestamp('last_seen_at').notNull().$defaultFn(() => new Date()),
    expiresAt: timestamp('expires_at').notNull(),
  },
  (t) => [index('sessions_user_idx').on(t.userId)],
)

export const workspaces = sqliteTable('workspaces', {
  id: id(),
  name: text('name').notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
})

export const workspaceMembers = sqliteTable(
  'workspace_members',
  {
    workspaceId: text('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: text('role', { enum: ['owner', 'editor'] }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.workspaceId, t.userId] }), index('workspace_members_user_idx').on(t.userId)],
)

export const apiTokens = sqliteTable(
  'api_tokens',
  {
    id: id(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    workspaceId: text('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    tokenHash: text('token_hash').notNull(),
    prefix: text('prefix').notNull(),
    scopes: text('scopes', { mode: 'json' }).$type<string[]>().notNull(),
    createdAt: createdAt(),
    lastUsedAt: timestamp('last_used_at'),
    expiresAt: timestamp('expires_at'),
    revokedAt: timestamp('revoked_at'),
    /**
     * Set when the access was granted through OAuth: the client and the address it
     * returned to. Such a row is the grant; its tokens live in oauth_tokens, and
     * token_hash holds the hash of a value that is never handed out.
     */
    oauthClientId: text('oauth_client_id'),
    oauthRedirectUri: text('oauth_redirect_uri'),
    /** The only projects the access reaches; null is all of them, those made later included. */
    projectIds: text('project_ids', { mode: 'json' }).$type<string[]>(),
    /** Whether it may create projects; null is as before this could be chosen: if it can write. */
    createProjects: integer('create_projects', { mode: 'boolean' }),
  },
  (t) => [uniqueIndex('api_tokens_hash_idx').on(t.tokenHash), index('api_tokens_user_idx').on(t.userId)],
)

/** OAuth authorization codes: single use, valid for a few minutes. */
export const oauthCodes = sqliteTable(
  'oauth_codes',
  {
    /** SHA-256 of the code. */
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    workspaceId: text('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    clientId: text('client_id').notNull(),
    clientName: text('client_name').notNull(),
    redirectUri: text('redirect_uri').notNull(),
    /** PKCE S256 challenge. */
    codeChallenge: text('code_challenge').notNull(),
    scopes: text('scopes', { mode: 'json' }).$type<string[]>().notNull(),
    expiresAt: timestamp('expires_at').notNull(),
    usedAt: timestamp('used_at'),
    /** The grant the code was exchanged for: presenting the code again revokes it. */
    tokenId: text('token_id').references(() => apiTokens.id, { onDelete: 'set null' }),
    /** The owner chose to replace this application's earlier access to the workspace when the code is exchanged. */
    replacePrevious: integer('replace_previous', { mode: 'boolean' }).notNull().default(false),
    /** As on the access the code is exchanged for. */
    projectIds: text('project_ids', { mode: 'json' }).$type<string[]>(),
    createProjects: integer('create_projects', { mode: 'boolean' }),
  },
  (t) => [index('oauth_codes_expires_idx').on(t.expiresAt)],
)

/** Access and refresh tokens of OAuth grants. */
export const oauthTokens = sqliteTable(
  'oauth_tokens',
  {
    /** SHA-256 of the token. */
    id: text('id').primaryKey(),
    tokenId: text('token_id')
      .notNull()
      .references(() => apiTokens.id, { onDelete: 'cascade' }),
    kind: text('kind', { enum: ['access', 'refresh'] }).notNull(),
    expiresAt: timestamp('expires_at').notNull(),
    /** Refresh tokens are single use: set when exchanged; presenting it again revokes the grant. */
    rotatedAt: timestamp('rotated_at'),
    /** For an access token refreshed with fewer scopes than its grant: those. Otherwise the grant's. */
    scopes: text('scopes', { mode: 'json' }).$type<string[]>(),
    createdAt: createdAt(),
  },
  (t) => [index('oauth_tokens_grant_idx').on(t.tokenId)],
)

// ── Projects & boards ────────────────────────────────────────────
export const projects = sqliteTable(
  'projects',
  {
    id: id(),
    workspaceId: text('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    color: text('color').notNull(),
    description: text('description'),
    /** General documentation, shown apart from the other projects. Otherwise an ordinary project. */
    documentation: integer('documentation', { mode: 'boolean' }).notNull().default(false),
    position: position('position').notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('projects_workspace_idx').on(t.workspaceId)],
)

export const boards = sqliteTable(
  'boards',
  {
    id: id(),
    workspaceId: text('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    projectId: text('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    position: position('position').notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('boards_project_idx').on(t.projectId)],
)

export const columns = sqliteTable(
  'board_columns',
  {
    id: id(),
    workspaceId: text('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    boardId: text('board_id')
      .notNull()
      .references(() => boards.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    position: position('position').notNull(),
    createdAt: createdAt(),
  },
  (t) => [index('columns_board_idx').on(t.boardId)],
)

export const cards = sqliteTable(
  'cards',
  {
    id: id(),
    workspaceId: text('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    boardId: text('board_id')
      .notNull()
      .references(() => boards.id, { onDelete: 'cascade' }),
    columnId: text('column_id')
      .notNull()
      .references(() => columns.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    description: text('description').notNull().default(''),
    /** Goes up each time the description changes, so two edits of it can't overwrite each other unnoticed. */
    version: integer('version').notNull().default(1),
    position: position('position').notNull(),
    dueAt: timestamp('due_at'),
    /** Ticked off by hand. The card stays in its column; moving it never sets this. */
    completed: integer('completed', { mode: 'boolean' }).notNull().default(false),
    archivedAt: timestamp('archived_at'),
    createdByUserId: text('created_by_user_id').references(() => users.id, { onDelete: 'set null' }),
    createdByTokenId: text('created_by_token_id').references(() => apiTokens.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('cards_column_idx').on(t.columnId, t.position),
    index('cards_board_idx').on(t.boardId),
    index('cards_due_idx').on(t.workspaceId, t.dueAt),
  ],
)

export const labels = sqliteTable(
  'labels',
  {
    id: id(),
    workspaceId: text('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    boardId: text('board_id')
      .notNull()
      .references(() => boards.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    color: text('color').notNull(),
    createdAt: createdAt(),
  },
  (t) => [index('labels_board_idx').on(t.boardId)],
)

export const cardLabels = sqliteTable(
  'card_labels',
  {
    cardId: text('card_id')
      .notNull()
      .references(() => cards.id, { onDelete: 'cascade' }),
    labelId: text('label_id')
      .notNull()
      .references(() => labels.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.cardId, t.labelId] }), index('card_labels_label_idx').on(t.labelId)],
)

export const checklists = sqliteTable(
  'checklists',
  {
    id: id(),
    workspaceId: text('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    cardId: text('card_id')
      .notNull()
      .references(() => cards.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    position: position('position').notNull(),
    createdAt: createdAt(),
  },
  (t) => [index('checklists_card_idx').on(t.cardId)],
)

export const checklistItems = sqliteTable(
  'checklist_items',
  {
    id: id(),
    workspaceId: text('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    checklistId: text('checklist_id')
      .notNull()
      .references(() => checklists.id, { onDelete: 'cascade' }),
    text: text('text').notNull(),
    done: integer('done', { mode: 'boolean' }).notNull().default(false),
    position: position('position').notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('checklist_items_checklist_idx').on(t.checklistId)],
)

/**
 * Comments on a card, by the person or by an agent. The author is the person (`author_user_id`)
 * or the agent's access (`author_token_id`), and only they change its text. Both references go
 * when what they name does: the name they had stays, and the comment is nobody's to edit then.
 */
export const cardComments = sqliteTable(
  'card_comments',
  {
    id: id(),
    workspaceId: text('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    cardId: text('card_id')
      .notNull()
      .references(() => cards.id, { onDelete: 'cascade' }),
    /** Markdown, up to MAX_COMMENT characters. */
    body: text('body').notNull(),
    authorKind: text('author_kind', { enum: ['user', 'agent'] }).notNull(),
    /** Set for a person's comments only. */
    authorUserId: text('author_user_id').references(() => users.id, { onDelete: 'set null' }),
    /** Set for an agent's comments only. */
    authorTokenId: text('author_token_id').references(() => apiTokens.id, { onDelete: 'set null' }),
    authorName: text('author_name').notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    /** When its text last changed; null while it is as written. */
    editedAt: timestamp('edited_at'),
  },
  (t) => [index('card_comments_card_idx').on(t.cardId, t.createdAt), index('card_comments_token_idx').on(t.authorTokenId)],
)

// ── Documents ────────────────────────────────────────────────────
export const pages = sqliteTable(
  'pages',
  {
    id: id(),
    workspaceId: text('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    projectId: text('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    parentId: text('parent_id').references((): AnySQLiteColumn => pages.id, { onDelete: 'cascade' }),
    title: text('title').notNull().default(''),
    icon: text('icon'),
    content: text('content').notNull().default(''),
    version: integer('version').notNull().default(1),
    position: position('position').notNull(),
    createdByUserId: text('created_by_user_id').references(() => users.id, { onDelete: 'set null' }),
    createdByTokenId: text('created_by_token_id').references(() => apiTokens.id, { onDelete: 'set null' }),
    updatedByUserId: text('updated_by_user_id').references(() => users.id, { onDelete: 'set null' }),
    updatedByTokenId: text('updated_by_token_id').references(() => apiTokens.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('pages_project_idx').on(t.projectId, t.parentId),
    // Deleting a page cascades to its children: without this index each delete scans every page.
    index('pages_parent_idx').on(t.parentId),
    index('pages_workspace_updated_idx').on(t.workspaceId, t.updatedAt),
  ],
)

export const cardPageLinks = sqliteTable(
  'card_page_links',
  {
    cardId: text('card_id')
      .notNull()
      .references(() => cards.id, { onDelete: 'cascade' }),
    pageId: text('page_id')
      .notNull()
      .references(() => pages.id, { onDelete: 'cascade' }),
    workspaceId: text('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    /** `manual`: linked explicitly. `mention`: referenced inside the page body. */
    source: text('source', { enum: ['manual', 'mention'] }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.cardId, t.pageId, t.source] }), index('card_page_links_page_idx').on(t.pageId)],
)

export const attachments = sqliteTable(
  'attachments',
  {
    id: id(),
    workspaceId: text('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    pageId: text('page_id').references(() => pages.id, { onDelete: 'cascade' }),
    cardId: text('card_id').references(() => cards.id, { onDelete: 'cascade' }),
    filename: text('filename').notNull(),
    mimeType: text('mime_type').notNull(),
    size: integer('size').notNull(),
    storageKey: text('storage_key').notNull(),
    createdByUserId: text('created_by_user_id').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (t) => [index('attachments_page_idx').on(t.pageId), index('attachments_card_idx').on(t.cardId)],
)

// ── Activity (audit trail for people and agents) ─────────────────
export const activity = sqliteTable(
  'activity',
  {
    id: id(),
    workspaceId: text('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    actorKind: text('actor_kind', { enum: ['user', 'agent'] }).notNull(),
    actorUserId: text('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
    actorTokenId: text('actor_token_id').references(() => apiTokens.id, { onDelete: 'set null' }),
    actorName: text('actor_name').notNull(),
    action: text('action').notNull(),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id').notNull(),
    summary: text('summary').notNull(),
    meta: text('meta', { mode: 'json' }).$type<Record<string, string | number | boolean | null>>().notNull().$defaultFn(() => ({})),
    createdAt: createdAt(),
  },
  (t) => [
    index('activity_workspace_idx').on(t.workspaceId, t.createdAt),
    index('activity_entity_idx').on(t.entityId, t.createdAt),
    index('activity_token_idx').on(t.actorTokenId, t.createdAt),
  ],
)

// ── Trash ────────────────────────────────────────────────────────
/**
 * What was deleted, kept for TRASH_DAYS. Deleting copies every row of the item and
 * of what it holds into trash_rows, then deletes them as before: what is in the
 * trash is gone from every table, search and live update, and restoring inserts
 * those rows again.
 */
export const trash = sqliteTable(
  'trash',
  {
    id: id(),
    workspaceId: text('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    kind: text('kind', { enum: TRASH_KINDS }).notNull(),
    /** The id the item had (for a link, `<cardId>:<pageId>`). */
    entityId: text('entity_id').notNull(),
    title: text('title').notNull(),
    /** Where it was, for people: "Project › Board › Column". */
    location: text('location').notNull().default(''),
    contents: text('contents', { mode: 'json' }).$type<TrashContents>().notNull().$defaultFn(() => ({})),
    /** Size of the attachments it holds. */
    bytes: integer('bytes').notNull().default(0),
    actorKind: text('actor_kind', { enum: ['user', 'agent'] }).notNull(),
    actorUserId: text('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
    actorTokenId: text('actor_token_id').references(() => apiTokens.id, { onDelete: 'set null' }),
    actorName: text('actor_name').notNull(),
    deletedAt: timestamp('deleted_at').notNull().$defaultFn(() => new Date()),
    expiresAt: timestamp('expires_at').notNull(),
  },
  (t) => [index('trash_workspace_idx').on(t.workspaceId, t.deletedAt), index('trash_expires_idx').on(t.expiresAt)],
)

export const trashRows = sqliteTable(
  'trash_rows',
  {
    /** Also the order in which the rows are inserted back: what holds something comes before it. */
    id: integer('id').primaryKey(),
    trashId: text('trash_id')
      .notNull()
      .references(() => trash.id, { onDelete: 'cascade' }),
    tableName: text('table_name').notNull(),
    /** The row exactly as stored, column by column. */
    data: text('data', { mode: 'json' }).$type<Record<string, unknown>>().notNull(),
    /** For attachments: their file stays in storage until the entry leaves the trash. */
    storageKey: text('storage_key'),
  },
  (t) => [index('trash_rows_trash_idx').on(t.trashId, t.id), index('trash_rows_storage_idx').on(t.storageKey)],
)

// ── History ──────────────────────────────────────────────────────
/**
 * Every change to a page or a card (and its checklists, labels, links and files), with who
 * made it and the value before and after, kept for HISTORY_DAYS. Text values are stored as
 * they are; the others (places, label lists, true or false) as JSON. Rows don't reference
 * the page or card: their history outlives them while they are in the trash.
 */
export const history = sqliteTable(
  'history',
  {
    id: id(),
    workspaceId: text('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    entityType: text('entity_type', { enum: ['page', 'card'] }).notNull(),
    entityId: text('entity_id').notNull(),
    kind: text('kind', { enum: HISTORY_KINDS }).notNull(),
    subjectId: text('subject_id'),
    before: text('before'),
    after: text('after'),
    meta: text('meta', { mode: 'json' }).$type<HistoryMeta>().notNull().$defaultFn(() => ({})),
    actorKind: text('actor_kind', { enum: ['user', 'agent'] }).notNull(),
    actorUserId: text('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
    actorTokenId: text('actor_token_id').references(() => apiTokens.id, { onDelete: 'set null' }),
    actorName: text('actor_name').notNull(),
    batchId: text('batch_id').notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('history_entity_idx').on(t.entityId, t.updatedAt),
    index('history_subject_idx').on(t.subjectId),
    index('history_user_idx').on(t.actorUserId, t.updatedAt),
    index('history_token_idx').on(t.actorTokenId, t.updatedAt),
    index('history_updated_idx').on(t.updatedAt),
    index('history_batch_idx').on(t.batchId),
  ],
)

// ── Vault (ciphertext only; keys never reach the server) ─────────
export const vaults = sqliteTable('vaults', {
  userId: text('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  kdf: text('kdf', { mode: 'json' }).$type<{
    algorithm: 'argon2id'
    salt: string
    memoryKiB: number
    iterations: number
    parallelism: number
  }>(),
  wrappedKey: text('wrapped_key'),
  recoveryWrappedKey: text('recovery_wrapped_key'),
  /** Goes up each time the vault is set up: a vault set up again after a reset has a new key. */
  keyVersion: integer('key_version').notNull().default(0),
  autoLockMinutes: integer('auto_lock_minutes').notNull().default(15),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
})

export const vaultItems = sqliteTable(
  'vault_items',
  {
    /** Generated client-side so it can be bound into the AES-GCM associated data. */
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    data: text('data').notNull(),
    /** The version of the vault key it was encrypted with (vaults.keyVersion when it was saved). */
    keyVersion: integer('key_version').notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('vault_items_user_idx').on(t.userId)],
)
