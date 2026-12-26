import { Fragment } from 'react'

/**
 * Names one after another («project · board · column»): each is read in its own direction, and the
 * line keeps the app's. A name alone is left as it is, and takes its direction from itself.
 */
export function Joined({ parts, separator = ' · ' }: { parts: (string | null | undefined)[]; separator?: string }) {
  const names = parts.filter(Boolean)
  if (names.length < 2) return names[0] ?? null
  return names.map((name, i) => (
    <Fragment key={i}>
      {i > 0 && separator}
      <bdi>{name}</bdi>
    </Fragment>
  ))
}
