import { Tooltip as T } from 'radix-ui'
import { type ReactNode, type RefObject, useState } from 'react'
import { Kbd } from './Kbd'

/** Whether a text that ends in an ellipsis when it doesn't fit (`truncate`) is cut short right now. */
export const cutShort = (el: HTMLElement | null) => Boolean(el && el.scrollWidth > el.clientWidth)

/**
 * A name's full text beside it, only while `text` (the element that shows it) is cut short: on
 * hovering `children` or reaching it with the keyboard, never on a touch screen. `disabled` keeps
 * it away, for instance while rows are being dragged.
 */
export function OverflowTooltip({
  label,
  text,
  side = 'right',
  disabled = false,
  children,
}: {
  label: string
  text: RefObject<HTMLElement | null>
  side?: 'top' | 'bottom' | 'left' | 'right'
  disabled?: boolean
  children: ReactNode
}) {
  const [open, setOpen] = useState(false)
  return (
    <T.Root open={open && !disabled} onOpenChange={(next) => setOpen(next && !disabled && cutShort(text.current))}>
      <T.Trigger asChild>{children}</T.Trigger>
      <T.Portal>
        <T.Content
          side={side}
          sideOffset={8}
          collisionPadding={8}
          className="z-50 max-w-[min(420px,calc(100vw-16px))] rounded-[8px] bg-ink px-2 py-1 text-[12px] font-medium break-words text-sheet shadow-md"
        >
          {label}
        </T.Content>
      </T.Portal>
    </T.Root>
  )
}

export function TooltipProvider({ children }: { children: ReactNode }) {
  return (
    <T.Provider delayDuration={350} skipDelayDuration={150}>
      {children}
    </T.Provider>
  )
}

export function Tooltip({ label, keys, side = 'top', children }: { label: ReactNode; keys?: string[]; side?: 'top' | 'bottom' | 'left' | 'right'; children: ReactNode }) {
  return (
    <T.Root>
      <T.Trigger asChild>{children}</T.Trigger>
      <T.Portal>
        <T.Content
          side={side}
          sideOffset={6}
          className="z-50 flex items-center gap-2 rounded-[8px] bg-ink px-2 py-1 text-[12px] font-medium text-sheet shadow-md"
        >
          {label}
          {keys && (
            <span className="opacity-70 [&_.kbd]:border-transparent [&_.kbd]:bg-white/15 [&_.kbd]:text-sheet [&_.kbd]:shadow-none">
              <Kbd keys={keys} />
            </span>
          )}
        </T.Content>
      </T.Portal>
    </T.Root>
  )
}
