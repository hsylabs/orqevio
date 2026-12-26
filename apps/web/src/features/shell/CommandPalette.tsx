import { searchable } from '@orqevio/shared'
import { Command, defaultFilter } from 'cmdk'
import { Dialog as D } from 'radix-ui'
import { Bot, FileText, FolderOpen, House, LockKeyhole, Moon, Plus, Search, Settings, SquareKanban, Sun, Trash2 } from 'lucide-react'
import { type ReactNode, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { useReturnFocus } from '../../components/ui/return-focus'
import { Joined } from '../../components/Joined'
import { patch } from '../../lib/api'
import { keepOpenOnOwnEscape } from '../../lib/ime'
import { useSearch } from '../../lib/queries'
import { applyTheme } from '../../lib/theme'
import { lockVault, useVaultLocked } from '../vault/session'
import { useWorkspace } from './workspace'
import { fold } from '../vault/fold'

/** Accents and case never matter when searching: "pagina" finds "Página". */
const filter = (value: string, search: string, keywords?: string[]) => defaultFilter(fold(value), fold(search), keywords?.map(fold))

export function CommandPalette({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const returnFocus = useReturnFocus(open)
  const { t } = useTranslation(['shell', 'common'])
  const { workspaceId, overview, openNewProject } = useWorkspace()
  const navigate = useNavigate()
  const vaultLocked = useVaultLocked()
  const [query, setQuery] = useState('')
  const [debounced, setDebounced] = useState('')
  const [withArchived, setWithArchived] = useState(false)
  const search = useSearch(workspaceId, debounced, undefined, withArchived)
  const base = `/w/${workspaceId}`

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(query), 160)
    return () => clearTimeout(timer)
  }, [query])

  useEffect(() => {
    if (!open) setQuery('')
  }, [open])

  const go = (to: string) => {
    onOpenChange(false)
    navigate(to)
  }
  const run = (fn: () => void) => {
    onOpenChange(false)
    fn()
  }

  const projects = overview?.projects ?? []
  const contentResults = (search.data ?? []).filter(() => searchable(debounced))
  const dark = document.documentElement.dataset.theme === 'dark'

  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-40 bg-[rgb(20_18_14/0.28)] backdrop-blur-[2px] data-[state=open]:animate-[overlay-in_0.15s_ease-out]" />
        <D.Content
          aria-label={t('palette.label')}
          onCloseAutoFocus={returnFocus}
          onEscapeKeyDown={keepOpenOnOwnEscape}
          className="fixed top-[14vh] left-1/2 z-50 w-[calc(100vw-32px)] max-w-[620px] -translate-x-1/2 overflow-hidden rounded-[18px] border border-line bg-sheet shadow-lg outline-none data-[state=open]:animate-[pop_0.18s_var(--ease-out-quint)]"
        >
          <D.Title className="sr-only">{t('palette.title')}</D.Title>
          <D.Description className="sr-only">{t('palette.description')}</D.Description>
          <Command label={t('palette.label')} loop filter={filter} className="flex max-h-[min(70vh,560px)] flex-col">
            {/* On a phone the search takes the whole line, and "with archived" goes under it: side by side they cut each other. */}
            <div className="flex flex-wrap items-center gap-x-3 border-b border-line px-4 pb-2.5 sm:flex-nowrap sm:pb-0">
              <Search className="size-[18px] shrink-0 text-ink-3" />
              <Command.Input
                value={query}
                onValueChange={setQuery}
                placeholder={t('palette.placeholder')}
                className="h-14 min-w-0 flex-1 bg-transparent text-[15.5px] outline-none placeholder:text-ink-3"
              />
              <label className="flex w-full shrink-0 cursor-pointer items-center gap-1.5 ps-[30px] text-[12px] text-ink-3 select-none sm:w-auto sm:ps-0">
                <input type="checkbox" checked={withArchived} onChange={(e) => setWithArchived(e.target.checked)} className="accent-[var(--accent)]" />
                {t('palette.includeArchived')}
              </label>
              <kbd className="kbd hidden sm:inline-flex">esc</kbd>
            </div>
            <Command.List className="min-h-0 flex-1 overflow-y-auto p-2 [&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:pt-2.5 [&_[cmdk-group-heading]]:pb-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:tracking-[0.08em] [&_[cmdk-group-heading]]:text-ink-3 [&_[cmdk-group-heading]]:uppercase">
              <Command.Empty className="px-4 py-10 text-center text-[13.5px] text-ink-3">
                {search.isFetching ? t('palette.searching') : t('palette.noResults')}
              </Command.Empty>

              {contentResults.length > 0 && (
                <Command.Group heading={t('palette.inContent')}>
                  {contentResults.map((r) => (
                    <Item
                      key={`${r.type}-${r.id}`}
                      value={`content ${r.type} ${r.id} ${r.title}`}
                      keywords={[debounced]}
                      icon={r.type === 'card' ? <SquareKanban /> : r.icon ? <span className="text-[14px]">{r.icon}</span> : <FileText />}
                      onSelect={() => go(r.type === 'card' ? `${base}/b/${r.boardId}?card=${r.id}` : `${base}/d/${r.id}`)}
                      hint={r.type === 'card' ? <Joined parts={[r.archived ? t('palette.archived') : null, r.boardName, r.columnName]} /> : r.projectName}
                    >
                      <span dir="auto" className="block truncate">{r.title || t('common:untitled')}</span>
                      {r.excerpt && <span dir="auto" className="block truncate text-[12px] text-ink-3">{r.excerpt}</span>}
                    </Item>
                  ))}
                </Command.Group>
              )}

              <Command.Group heading={t('palette.navigate')}>
                <Item value={t('palette.keywords.home')} icon={<House />} onSelect={() => go(base)}>
                  {t('nav.home')}
                </Item>
                <Item value={t('palette.keywords.vault')} icon={<LockKeyhole />} onSelect={() => go(`${base}/vault`)}>
                  {t('nav.vault')}
                </Item>
                <Item value={t('palette.keywords.agents')} icon={<Bot />} onSelect={() => go(`${base}/agents`)}>
                  {t('nav.agents')}
                </Item>
                <Item value={t('palette.keywords.trash')} icon={<Trash2 />} onSelect={() => go(`${base}/trash`)}>
                  {t('nav.trash')}
                </Item>
                <Item value={t('palette.keywords.settings')} icon={<Settings />} onSelect={() => go(`${base}/settings`)}>
                  {t('user.settings')}
                </Item>
              </Command.Group>

              {projects.length > 0 && (
                <Command.Group heading={t('palette.structure')}>
                  {projects.map((p) => (
                    <Item key={p.id} value={`${t('palette.keywords.project')} ${p.name} ${p.id}`} icon={<FolderOpen />} onSelect={() => go(`${base}/p/${p.id}`)} hint={t('palette.project')}>
                      {p.name}
                    </Item>
                  ))}
                  {projects.flatMap((p) =>
                    p.boards.map((b) => (
                      <Item key={b.id} value={`${t('palette.keywords.board')} ${b.name} ${p.name} ${b.id}`} icon={<SquareKanban />} onSelect={() => go(`${base}/b/${b.id}`)} hint={p.name}>
                        {b.name}
                      </Item>
                    )),
                  )}
                  {projects.flatMap((p) =>
                    p.pages.map((pg) => (
                      <Item
                        key={pg.id}
                        value={`${t('palette.keywords.page')} ${pg.title || t('common:untitled')} ${p.name} ${pg.id}`}
                        icon={pg.icon ? <span className="text-[14px]">{pg.icon}</span> : <FileText />}
                        onSelect={() => go(`${base}/d/${pg.id}`)}
                        hint={p.name}
                      >
                        {pg.title || t('common:untitled')}
                      </Item>
                    )),
                  )}
                </Command.Group>
              )}

              <Command.Group heading={t('palette.actions')}>
                <Item value={t('palette.keywords.newProject')} icon={<Plus />} onSelect={() => run(openNewProject)}>
                  {t('palette.newProject')}
                </Item>
                <Item
                  value={t('palette.keywords.theme')}
                  icon={dark ? <Sun /> : <Moon />}
                  onSelect={() =>
                    run(() => {
                      const next = dark ? 'light' : 'dark'
                      applyTheme(next)
                      void patch('/account', { theme: next }).catch(() => {})
                    })
                  }
                >
                  {dark ? t('palette.lightTheme') : t('palette.darkTheme')}
                </Item>
                {!vaultLocked && (
                  <Item value={t('palette.keywords.lockVault')} icon={<LockKeyhole />} onSelect={() => run(lockVault)}>
                    {t('palette.lockVault')}
                  </Item>
                )}
              </Command.Group>
            </Command.List>
            <div className="flex items-center gap-4 border-t border-line px-4 py-2 text-[11.5px] text-ink-3">
              <span className="flex items-center gap-1.5">
                <kbd className="kbd">↑</kbd>
                <kbd className="kbd">↓</kbd> {t('palette.hintNavigate')}
              </span>
              <span className="flex items-center gap-1.5">
                <kbd className="kbd">↵</kbd> {t('palette.hintOpen')}
              </span>
              {search.isFetching && <span className="ms-auto">{t('palette.searching')}</span>}
            </div>
          </Command>
        </D.Content>
      </D.Portal>
    </D.Root>
  )
}

function Item({ value, icon, children, onSelect, hint, keywords }: { value: string; icon: ReactNode; children: ReactNode; onSelect: () => void; hint?: ReactNode; keywords?: string[] }) {
  return (
    <Command.Item
      value={value}
      keywords={keywords}
      onSelect={onSelect}
      className="flex min-h-10 cursor-default items-center gap-3 rounded-[10px] px-2.5 py-1.5 text-[13.5px] text-ink outline-none select-none data-[selected=true]:bg-hover [&>svg]:size-[16px] [&>svg]:shrink-0 [&>svg]:text-ink-3"
    >
      <span className="grid size-[18px] shrink-0 place-items-center text-ink-3 [&>svg]:size-[16px]">{icon}</span>
      {/* On a phone the hint goes under the name, not beside it: there is no room for both on one line. */}
      <span className="flex min-w-0 flex-1 flex-col sm:flex-row sm:items-center sm:gap-3">
        <span className="min-w-0 flex-1">{children}</span>
        {hint && <span dir={typeof hint === 'string' ? 'auto' : undefined} className="truncate text-[12px] text-ink-3 sm:max-w-[40%] sm:shrink-0">{hint}</span>}
      </span>
    </Command.Item>
  )
}
