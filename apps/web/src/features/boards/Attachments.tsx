import type { AttachmentDTO, TrashedDTO } from '@orqevio/shared'
import { Download, Ellipsis, File as FileIcon, FolderInput, Paperclip, Pencil, Trash } from 'lucide-react'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { MenuContent, MenuItem, MenuRoot, MenuSeparator, MenuTrigger } from '../../components/ui/Menu'
import { Spinner } from '../../components/ui/Spinner'
import { useConfirm } from '../../components/ui/confirm'
import { usePrompt } from '../../components/ui/prompt'
import { del, errorMessage, patch } from '../../lib/api'
import { bytes } from '../../lib/format'
import { type UploadTarget, uploadFile } from '../docs/editor/Editor'
import { toastTrashed, trashNote } from '../../lib/trash'
import { MoveAttachmentDialog } from './MoveAttachmentDialog'

/**
 * A file's address with its name: a download the browser kept from before a rename, under the old
 * name it was sent with, isn't used again.
 */
const named = (a: AttachmentDTO) => `${a.url}?name=${encodeURIComponent(a.filename)}`

/** The length of a file's name without its extension: what renaming it selects first. */
const stem = (name: string) => {
  const dot = name.lastIndexOf('.')
  return dot > 0 ? dot : name.length
}

export function Attachments({ items, target, onChanged }: { items: AttachmentDTO[]; target: UploadTarget; onChanged: () => void }) {
  const { t } = useTranslation('boards')
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [moving, setMoving] = useState<AttachmentDTO | null>(null)
  const confirm = useConfirm()
  const prompt = usePrompt()

  async function upload(files: File[]) {
    setBusy(true)
    // One that fails says so, by name, and the others still go up.
    for (const file of files) {
      try {
        await uploadFile(file, target)
      } catch (error) {
        toast.error(`${file.name}: ${errorMessage(error)}`)
      }
    }
    onChanged()
    setBusy(false)
  }

  async function rename(a: AttachmentDTO) {
    const name = await prompt({ title: t('attachments.renameTitle'), label: t('attachments.renameLabel'), initialValue: a.filename, maxLength: 180, selection: [0, stem(a.filename)] })
    if (!name || name === a.filename) return
    try {
      await patch(`/attachments/${a.id}`, { name })
      onChanged()
    } catch (error) {
      toast.error(errorMessage(error))
    }
  }

  async function remove(a: AttachmentDTO) {
    if (!(await confirm({ title: t('attachments.deleteConfirm', { name: a.filename }), description: trashNote(), confirmLabel: t('actions.delete'), danger: true }))) return
    try {
      const trashed = await del<TrashedDTO>(`/attachments/${a.id}`)
      onChanged()
      toastTrashed(t('attachments.deleted', { name: a.filename }), trashed)
    } catch (error) {
      toast.error(errorMessage(error))
    }
  }

  return (
    <div className="flex flex-col gap-1.5">
      {items.map((a) => (
        <div key={a.id} className="group flex items-center gap-2.5 rounded-[10px] border border-line bg-surface p-1.5 pe-2">
          {a.isImage ? (
            <img src={a.url} alt="" className="size-10 shrink-0 rounded-[7px] object-cover ring-1 ring-line" loading="lazy" />
          ) : (
            <span className="grid size-10 shrink-0 place-items-center rounded-[7px] bg-sunken text-ink-3">
              <FileIcon className="size-4" />
            </span>
          )}
          <span className="min-w-0 flex-1">
            <a href={named(a)} target="_blank" rel="noopener noreferrer" dir="auto" className="block truncate text-[13px] font-medium hover:underline">
              {a.filename}
            </a>
            <span className="text-[11.5px] text-ink-3">{bytes(a.size)}</span>
          </span>
          <a href={named(a)} download={a.filename} aria-label={t('attachments.download', { name: a.filename })} className="grid size-7 place-items-center rounded-[7px] text-ink-3 hover:bg-hover hover:text-ink">
            <Download className="size-3.5" />
          </a>
          <MenuRoot>
            <MenuTrigger asChild>
              <button
                type="button"
                aria-label={t('attachments.actions', { name: a.filename })}
                className="grid size-7 place-items-center rounded-[7px] text-ink-3 opacity-0 group-hover:opacity-100 group-has-[:focus-visible]:opacity-100 pointer-coarse:opacity-100 hover:bg-hover hover:text-ink focus-visible:opacity-100 data-[state=open]:opacity-100"
              >
                <Ellipsis className="size-3.5" />
              </button>
            </MenuTrigger>
            <MenuContent align="end">
              <MenuItem icon={<Pencil />} onSelect={() => void rename(a)}>
                {t('actions.rename')}
              </MenuItem>
              <MenuItem icon={<FolderInput />} onSelect={() => setMoving(a)}>
                {t('attachments.move')}
              </MenuItem>
              <MenuSeparator />
              <MenuItem icon={<Trash />} danger onSelect={() => void remove(a)}>
                {t('actions.delete')}
              </MenuItem>
            </MenuContent>
          </MenuRoot>
        </div>
      ))}
      {moving && <MoveAttachmentDialog file={moving} from={target} onClose={() => setMoving(null)} onMoved={onChanged} />}
      <button type="button" onClick={() => input.current?.click()} disabled={busy} className="flex items-center gap-2 self-start rounded-[8px] px-1 py-1 text-[13px] text-ink-3 hover:text-ink">
        {busy ? <Spinner className="size-4" /> : <Paperclip className="size-4" />}
        {busy ? t('attachments.uploading') : t('attachments.attach')}
      </button>
      <input
        ref={input}
        type="file"
        multiple
        hidden
        onChange={(e) => {
          const files = [...(e.target.files ?? [])]
          e.target.value = ''
          if (files.length) void upload(files)
        }}
      />
    </div>
  )
}
