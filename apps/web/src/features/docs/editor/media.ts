import { type AttachmentDTO, type MediaKind, attachmentIdOf, mediaKind } from '@orqevio/shared'
import { Extension } from '@tiptap/core'
import type { Node as PMNode } from '@tiptap/pm/model'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { Decoration, DecorationSet, type EditorView } from '@tiptap/pm/view'
import i18next, { t } from 'i18next'
import { canViewPdf } from '../../../lib/browser'

/**
 * Video and audio attached here, played where they are linked: a paragraph that holds only a link
 * to one (`[clip.mp4](/api/attachments/<id>)`, as the editor puts a file) shows its player under the
 * link. A PDF shows in the browser's own viewer the same way, where the browser has one that shows
 * it (see canViewPdf). The Markdown stays the link, which GitHub shows as one. Only this copy's own
 * attachments, by the type the server keeps for them: nothing from another site is ever shown.
 */

/** What is shown under a file's link: a player, or a PDF's viewer. */
export type Shown = MediaKind | 'pdf'

/** The attachments that are played or shown, by id. */
export type Playable = ReadonlyMap<string, Shown>

/** What an attachment shows under its link, if anything. */
export function shownAs(attachment: Pick<AttachmentDTO, 'mimeType'>): Shown | null {
  if (attachment.mimeType === 'application/pdf') return canViewPdf() ? 'pdf' : null
  return mediaKind(attachment.mimeType)
}

/** Which of `attachments` are played or shown, and as what. */
export function playable(attachments: readonly AttachmentDTO[]): Map<string, Shown> {
  const known = new Map<string, Shown>()
  for (const attachment of attachments) {
    const kind = shownAs(attachment)
    if (kind) known.set(attachment.id, kind)
  }
  return known
}

/** What a link to `href` plays, if it leads to one of `known`. */
const kindOf = (href: string | null, known: Playable) => {
  const id = href && attachmentIdOf(href)
  return (id && known.get(id)) || null
}

/** A player's or a viewer's name, said in the app's language: «Video: clip.mp4», «PDF: informe.pdf». */
const label = (element: HTMLElement) => {
  const kind = element.localName === 'iframe' ? 'pdf' : element.localName === 'audio' ? 'audio' : 'video'
  const name = t(`docs:editor.media.${kind}`, { name: element.dataset.name ?? '' })
  element.setAttribute(kind === 'pdf' ? 'title' : 'aria-label', name)
}

// In the language the app turns to, as the players already shown are.
i18next.on('languageChanged', () => {
  for (const element of document.querySelectorAll<HTMLElement>('.orq-media > video, .orq-media > audio, .orq-media > iframe')) label(element)
})

/**
 * A PDF in the browser's own viewer, framed: asked for `?view`, which the server answers only for a
 * PDF of a page or a card, still sandboxed and framed by the app alone. Nothing of the app is put in
 * the frame, and the app never reads it.
 */
function viewer(box: HTMLElement, src: string, name: string) {
  const frame = document.createElement('iframe')
  frame.dataset.name = name
  label(frame)
  frame.setAttribute('loading', 'lazy')
  frame.setAttribute('referrerpolicy', 'same-origin')
  frame.src = `${src}?view`
  box.append(frame)
  return box
}

/** A player of `src`, named `name`, or a PDF's viewer; one the browser can't play hides, and its link stays. */
export function player(kind: Shown, src: string, name: string) {
  const box = document.createElement('span')
  box.className = 'orq-media'
  box.dataset.media = kind
  box.contentEditable = 'false'
  if (kind === 'pdf') return viewer(box, src, name)
  const media = document.createElement(kind)
  media.controls = true
  media.preload = 'metadata'
  // On an iPhone, in its place rather than full screen.
  if (kind === 'video') media.setAttribute('playsinline', '')
  media.dataset.name = name
  label(media)
  media.addEventListener('error', () => box.setAttribute('data-error', ''))
  media.src = src
  box.append(media)
  return box
}

/** The address a paragraph links to with all its text, if it does: a file put on a line of its own. */
export function linkedAlone(paragraph: PMNode) {
  if (paragraph.type.name !== 'paragraph' || paragraph.childCount === 0) return null
  let href: string | null = null
  for (let i = 0; i < paragraph.childCount; i++) {
    const child = paragraph.child(i)
    const link = child.isText ? child.marks.find((mark) => mark.type.name === 'link') : undefined
    const to = link ? String(link.attrs.href ?? '') : ''
    if (!to || (href !== null && to !== href)) return null
    href = to
  }
  return href
}

interface MediaState {
  known: Playable
  decorations: DecorationSet
}

export const mediaKey = new PluginKey<MediaState>('attachmentMedia')

function decorate(doc: PMNode, known: Playable) {
  if (known.size === 0) return DecorationSet.empty
  const players: Decoration[] = []
  doc.descendants((node, pos) => {
    if (node.type.name !== 'paragraph') return !node.isTextblock
    const href = linkedAlone(node)
    const kind = kindOf(href, known)
    if (!kind || !href) return false
    const name = node.textContent
    // At the end of its line, after the link. Drawn again only when what it plays changes, so that
    // one playing keeps playing while the page is written.
    players.push(
      Decoration.widget(pos + 1 + node.content.size, () => player(kind, href, name), {
        side: 1,
        key: `${kind}\u0000${href}\u0000${name}`,
        ignoreSelection: true,
        // Its controls are its own: a press on them doesn't place the cursor. A file dropped on it is
        // the editor's, as anywhere else on the page.
        stopEvent: (event) => !event.type.startsWith('drag') && event.type !== 'drop',
      }),
    )
    return false
  })
  return DecorationSet.create(doc, players)
}

/** Tells the editor which attachments are played: those of what it edits, and those uploaded since. */
export function setPlayable(view: EditorView, known: Playable) {
  view.dispatch(view.state.tr.setMeta(mediaKey, known).setMeta('addToHistory', false))
}

export const AttachmentMedia = Extension.create<object, { known: Playable }>({
  name: 'attachmentMedia',
  addStorage: () => ({ known: new Map() }),
  addProseMirrorPlugins() {
    // Kept beyond the editor's state: one made again (a page reloaded from the server) plays them too.
    const storage = this.storage
    return [
      new Plugin<MediaState>({
        key: mediaKey,
        state: {
          init: (_, state) => ({ known: storage.known, decorations: decorate(state.doc, storage.known) }),
          apply: (tr, value, _old, state) => {
            const known = (tr.getMeta(mediaKey) as Playable | undefined) ?? value.known
            if (!tr.docChanged && known === value.known) return value
            storage.known = known
            return { known, decorations: decorate(state.doc, known) }
          },
        },
        props: {
          decorations: (state) => mediaKey.getState(state)?.decorations,
        },
      }),
    ]
  },
})

/**
 * Shows the players of Markdown shown, not edited (a comment): after each link to one of `known`
 * that is alone on its line. Once per link, however many times it is called.
 */
export function showPlayers(root: ParentNode | null, known: Playable) {
  if (!root || known.size === 0) return
  for (const line of root.querySelectorAll('p')) {
    const links = [...line.childNodes].filter((child) => !(child.nodeType === Node.TEXT_NODE && !child.textContent?.trim()))
    const [link] = links
    if (links.length !== 1 || !(link instanceof HTMLAnchorElement) || line.querySelector('.orq-media')) continue
    const href = link.getAttribute('href')
    const kind = kindOf(href, known)
    if (kind && href) line.append(player(kind, href, link.textContent ?? ''))
  }
}
