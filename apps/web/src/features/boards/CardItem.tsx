import type { CardSummaryDTO, LabelDTO } from '@orqevio/shared'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { Bot, Calendar, Check, FileText, MessageSquare, Paperclip, TextAlignStart } from 'lucide-react'
import { type MouseEvent, type SyntheticEvent, memo, useCallback, useId } from 'react'
import { useTranslation } from 'react-i18next'
import { Phrases } from '../../components/Phrases'
import { currentLocale } from '../../i18n'
import { intlLocale } from '../../lib/intl-locale'
import { cn } from '../../lib/cn'
import { dueLabel, dueState } from '../../lib/format'
import { useAgentHighlight } from '../../lib/realtime'
import { useSetCompleted } from './completed'

export function DueChip({ dueAt, completed = false, className }: { dueAt: string; completed?: boolean; className?: string }) {
  // Renders again when the language changes, as the label and date follow it.
  useTranslation()
  // A card ticked off is not late, nor due soon: its date stays, quietly.
  const state = completed ? 'later' : dueState(dueAt)
  return (
    <span
      className={cn(
        'inline-flex h-[20px] items-center gap-1 rounded-[6px] px-1.5 text-[11.5px] font-medium tabular',
        state === 'overdue' && 'bg-danger-soft text-danger',
        state === 'today' && 'bg-accent-soft text-accent-text',
        state === 'soon' && 'bg-[color-mix(in_oklab,var(--warn)_14%,transparent)] text-warn',
        state === 'later' && 'text-ink-3',
        className,
      )}
      title={new Date(dueAt).toLocaleDateString(intlLocale(currentLocale()), { dateStyle: 'full', timeZone: 'UTC' })}
    >
      <Calendar className="size-3" />
      {dueLabel(dueAt)}
    </span>
  )
}

/** The round tick of a card ticked off, green; an empty ring where it can be ticked. */
export function CompletedMark({ completed, className }: { completed: boolean; className?: string }) {
  return completed ? (
    <span className={cn('grid size-4 shrink-0 place-items-center rounded-full bg-ok text-surface', className)}>
      <Check className="size-2.5" strokeWidth={3.5} />
    </span>
  ) : (
    <span className={cn('block size-4 shrink-0 rounded-full border-[1.5px] border-ink-4 transition-colors hover:border-ok', className)} />
  )
}

export function ProgressRing({ done, total, size = 14 }: { done: number; total: number; size?: number }) {
  const r = (size - 3) / 2
  const c = 2 * Math.PI * r
  const complete = total > 0 && done === total
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true" className="-rotate-90">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--line-strong)" strokeWidth="2" />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke={complete ? 'var(--ok)' : 'var(--accent)'}
        strokeWidth="2"
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={c - (total ? done / total : 0) * c}
        style={{ transition: 'stroke-dashoffset 0.4s var(--ease-out-quint)' }}
      />
    </svg>
  )
}

interface CardViewProps {
  card: CardSummaryDTO
  labels: Map<string, LabelDTO>
  overlay?: boolean
  ghost?: boolean
  /**
   * Given on a board: the ring beside the title ticks the card off, shown on hovering the card. It
   * is for the pointer only; screen readers and the keyboard have their own control beside the card.
   */
  onToggle?: () => void
}

/** Kept from the card underneath: a press on the ring neither opens the card nor starts dragging it. */
const keep = (e: SyntheticEvent) => e.stopPropagation()

export const CardView = memo(function CardView({ card, labels, overlay, ghost, onToggle }: CardViewProps) {
  const { t } = useTranslation('boards')
  const agent = useAgentHighlight(card.id)
  const cardLabels = card.labelIds.map((id) => labels.get(id)).filter((l): l is LabelDTO => Boolean(l))
  const hasMeta = card.dueAt || card.checklist.total || card.hasDescription || card.linkedPages || card.attachments || card.comments || card.createdBy?.kind === 'agent'
  return (
    <div
      className={cn(
        'group/card relative rounded-[11px] border border-line bg-surface px-3 pt-2.5 pb-2.5 text-start shadow-sm transition-[box-shadow,border-color,transform] duration-150',
        !overlay && !ghost && 'hover:border-line-strong hover:shadow-md',
        overlay && 'rotate-[-2deg] scale-[1.03] cursor-grabbing border-line-strong shadow-lg',
        ghost && 'opacity-35 [&>*]:invisible',
        agent && 'agent-glow border-agent/40',
      )}
    >
      {agent && (
        <span className="animate-pop absolute -top-2.5 end-2 inline-flex h-5 items-center gap-1 rounded-full bg-agent px-2 text-[10.5px] font-semibold text-agent-ink shadow-md">
          <Bot className="size-3" />
          {agent}
        </span>
      )}
      {cardLabels.length > 0 && (
        <div className="mb-1.5 flex flex-wrap gap-1">
          {cardLabels.map((l) =>
            l.name ? (
              <span key={l.id} className={cn('label-chip', `c-${l.color}`)}>
                <span dir="auto" className="truncate">{l.name}</span>
              </span>
            ) : (
              <span key={l.id} className={cn('label-bar', `c-${l.color}`)} />
            ),
          )}
        </div>
      )}
      <div className="flex items-start">
        {onToggle ? (
          <span
            aria-hidden="true"
            onMouseDown={keep}
            onTouchStart={keep}
            onPointerDown={keep}
            onClick={(e: MouseEvent) => {
              e.stopPropagation()
              onToggle()
            }}
            className={cn(
              // A finger can't hover to bring it: on a touch screen the card's sheet ticks it, and a tap on it opens the card.
              'card-tick mt-px flex shrink-0 cursor-pointer overflow-hidden transition-[width,margin,opacity] duration-150 pointer-coarse:pointer-events-none',
              card.completed ? 'me-1.5 w-4' : 'me-0 w-0 opacity-0 group-hover/sortable:me-1.5 group-hover/sortable:w-4 group-hover/sortable:opacity-100',
            )}
          >
            <CompletedMark completed={card.completed} />
          </span>
        ) : (
          card.completed && <CompletedMark completed className="mt-px me-1.5" />
        )}
        <p dir="auto" className={cn('min-w-0 flex-1 text-[13.5px] leading-snug font-[520] [overflow-wrap:anywhere]', card.completed ? 'text-ink-3' : 'text-ink')}>
          <Phrases text={card.title} />
          {card.completed && !onToggle && <span className="sr-only"> · {t('card.a11y.completed')}</span>}
        </p>
      </div>
      {hasMeta ? (
        <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11.5px] text-ink-3">
          {card.dueAt && <DueChip dueAt={card.dueAt} completed={card.completed} />}
          {card.checklist.total > 0 && (
            <span className={cn('inline-flex items-center gap-1 tabular', card.checklist.done === card.checklist.total && 'text-ok')} title={t('card.checklist')}>
              <ProgressRing done={card.checklist.done} total={card.checklist.total} />
              {card.checklist.done}/{card.checklist.total}
            </span>
          )}
          {card.hasDescription && <TextAlignStart className="size-3.5" aria-label={t('card.hasDescription')} />}
          {card.linkedPages > 0 && (
            <span className="inline-flex items-center gap-0.5" title={t('card.linkedDocs')}>
              <FileText className="size-3.5" />
              {card.linkedPages}
            </span>
          )}
          {card.attachments > 0 && (
            <span className="inline-flex items-center gap-0.5" title={t('card.attachments')}>
              <Paperclip className="size-3.5" />
              {card.attachments}
            </span>
          )}
          {card.comments > 0 && (
            <span className="inline-flex items-center gap-0.5" title={t('card.comments')}>
              <MessageSquare className="size-3.5" />
              {card.comments}
            </span>
          )}
          {card.createdBy?.kind === 'agent' && (
            <span className="ms-auto inline-flex items-center gap-1 text-agent" title={t('card.createdByName', { name: card.createdBy.name })}>
              <Bot className="size-3.5" />
            </span>
          )}
        </div>
      ) : null}
    </div>
  )
})

/** What a card shows besides its title, said in words: its name alone left out its labels and due date. */
function useCardDescription(card: CardSummaryDTO, labels: Map<string, LabelDTO>) {
  const { t } = useTranslation('boards')
  const names = card.labelIds.map((id) => labels.get(id)).filter((l): l is LabelDTO => Boolean(l)).map((l) => l.name || t('labels.unnamed'))
  return [
    card.completed && t('card.a11y.completed'),
    names.length && t('card.a11y.labels', { list: new Intl.ListFormat(currentLocale(), { type: 'conjunction' }).format(names) }),
    card.dueAt && t('card.a11y.due', { date: dueLabel(card.dueAt) }),
    card.checklist.total > 0 && t('card.a11y.checklist', { done: card.checklist.done, total: card.checklist.total }),
    card.hasDescription && t('card.hasDescription'),
    card.linkedPages > 0 && `${t('card.linkedDocs')}: ${card.linkedPages}`,
    card.attachments > 0 && `${t('card.attachments')}: ${card.attachments}`,
    card.comments > 0 && `${t('card.comments')}: ${card.comments}`,
    card.createdBy?.kind === 'agent' && t('card.createdByName', { name: card.createdBy.name }),
  ]
    .filter(Boolean)
    .join('. ')
}

export function SortableCard({ card, labels, onOpen, disabled }: { card: CardSummaryDTO; labels: Map<string, LabelDTO>; onOpen: (id: string) => void; disabled: boolean }) {
  const { t } = useTranslation('boards')
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: card.id,
    data: { type: 'card', title: card.title },
    disabled,
  })
  const described = useId()
  const description = useCardDescription(card, labels)
  const setCompleted = useSetCompleted()
  const { id, boardId, completed } = card
  // The same function while the card stays as it is, so the card isn't drawn again for each step of a drag.
  const toggle = useCallback(() => void setCompleted({ id, boardId }, !completed), [setCompleted, id, boardId, completed])
  // An item of its column's list, with the card inside it: the drag attributes make whatever has them a button.
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Translate.toString(transform), transition }} className="group/sortable relative list-none">
      <div
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        aria-roledescription={t('card.roleDescription')}
        aria-label={card.title}
        aria-describedby={[attributes['aria-describedby'], description && described].filter(Boolean).join(' ') || undefined}
        onClick={() => onOpen(card.id)}
        onKeyDown={(e) => {
          listeners?.onKeyDown?.(e)
          if (e.key === 'Enter' && !e.defaultPrevented) onOpen(card.id)
        }}
        // Resting a finger on it starts a drag: no text selection or system menu instead.
        className="rounded-[11px] outline-none select-none [-webkit-touch-callout:none] focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-sunken"
      >
        <CardView card={card} labels={labels} ghost={isDragging} onToggle={toggle} />
      </div>
      {/* The same as the ring, for screen readers and voice control: beside the card, not inside the
          button it is. Out of the Tab order, so each card is one stop; the keyboard ticks it in its sheet. */}
      <button type="button" role="checkbox" aria-checked={card.completed} tabIndex={-1} aria-label={t('card.completedFor', { title: card.title })} onClick={toggle} className="sr-only" />
      {description && (
        <span id={described} className="sr-only">
          {description}
        </span>
      )}
    </li>
  )
}
