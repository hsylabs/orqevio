import { SmilePlus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Popover } from '../../components/ui/Popover'

const ICONS = ['📄', '📝', '📌', '📎', '📚', '📖', '🧭', '🎯', '🚀', '💡', '🧪', '🛠️', '⚙️', '🔒', '🔑', '🗂️', '📁', '📊', '📈', '🗓️', '✅', '❗', '❓', '💬', '🧩', '🏁', '🌱', '🔥', '⭐', '🎨', '🧠', '🤖', '📦', '🧾', '🏷️', '🔗', '🌍', '🏠', '💼', '📣', '🛡️', '⏱️', '🎉', '🧑‍💻', '🗺️', '📐', '🔍', '✍️']

export function IconPicker({ value, onChange }: { value: string | null; onChange: (icon: string | null) => void }) {
  const { t } = useTranslation('docs')
  const [open, setOpen] = useState(false)
  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
      className="w-[296px] p-2"
      trigger={
        value ? (
          <button type="button" aria-label={t('icon.change')} className="grid size-14 place-items-center rounded-[14px] text-[40px] leading-none transition-colors hover:bg-hover">
            {value}
          </button>
        ) : (
          <button type="button" className="flex h-7 items-center gap-1.5 rounded-[8px] px-2 text-[12.5px] text-ink-3 opacity-0 transition-opacity group-hover/title:opacity-100 hover:bg-hover hover:text-ink focus-visible:opacity-100 data-[state=open]:opacity-100">
            <SmilePlus className="size-4" />
            {t('icon.add')}
          </button>
        )
      }
    >
      <IconChoices
        value={value}
        onPick={(icon) => {
          onChange(icon)
          setOpen(false)
        }}
      />
    </Popover>
  )
}

/** The icons a page can have, and taking its own away: in the page's picker and in a list's row menu. */
export function IconChoices({ value, onPick }: { value: string | null; onPick: (icon: string | null) => void }) {
  const { t } = useTranslation('docs')
  return (
    <>
      <div className="grid grid-cols-8 gap-0.5">
        {ICONS.map((icon) => (
          <button key={icon} type="button" onClick={() => onPick(icon)} aria-label={t('icon.use', { icon })} aria-pressed={icon === value} className="grid size-8 place-items-center rounded-[8px] text-[19px] hover:bg-hover aria-pressed:bg-press">
            {icon}
          </button>
        ))}
      </div>
      {value && (
        <button type="button" onClick={() => onPick(null)} className="mt-2 w-full rounded-[8px] py-1.5 text-[12.5px] font-medium text-ink-3 hover:bg-hover hover:text-ink">
          {t('icon.remove')}
        </button>
      )}
    </>
  )
}
