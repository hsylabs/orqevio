import { useTranslation } from 'react-i18next'
import { Link, useRouteError } from 'react-router'
import { LogoMark } from '../../components/Logo'
import { Button } from '../../components/ui/Button'

export function FullScreenLoader() {
  const { t } = useTranslation()
  return (
    <div className="grid min-h-dvh place-items-center bg-desk" aria-busy="true" aria-label={t('loading')}>
      <LogoMark size={36} className="animate-pulse" />
    </div>
  )
}

export function NotFound({ standalone, title, body }: { standalone?: boolean; title?: string; body?: string }) {
  const { t } = useTranslation()
  return (
    <div className={standalone ? 'grid min-h-dvh place-items-center bg-desk px-6' : 'grid h-full place-items-center px-6'}>
      <div className="animate-rise text-center">
        <p className="font-mono text-[12px] tracking-[0.2em] text-ink-3">404</p>
        <h1 className="mt-3 font-display text-[34px] font-medium">{title ?? t('notFound.title')}</h1>
        <p className="mt-2 text-ink-2">{body ?? t('notFound.body')}</p>
        <Link to="/" className="mt-6 inline-block">
          <Button variant="primary">{t('actions.backHome')}</Button>
        </Link>
      </div>
    </div>
  )
}

/**
 * What is shown instead of the app when a screen fails to draw or to load: a way back in, and
 * what went wrong for whoever reports it.
 */
export function Crash() {
  const { t } = useTranslation()
  const error = useRouteError()
  const details = error instanceof Error ? (error.stack?.includes(error.message) ? error.stack : `${error.message}\n${error.stack ?? ''}`) : String(error)
  return (
    <div role="alert" className="grid min-h-dvh place-items-center bg-desk px-6 py-10">
      <div className="animate-rise w-full max-w-[460px] text-center">
        <LogoMark size={36} className="mx-auto" />
        <h1 className="mt-4 font-display text-[30px] font-medium">{t('crash.title')}</h1>
        <p className="mt-2 text-ink-2">{t('crash.body')}</p>
        <Button variant="primary" className="mt-6" onClick={() => window.location.reload()}>
          {t('crash.reload')}
        </Button>
        <details className="mt-6 text-start">
          <summary className="cursor-pointer text-center text-[12px] text-ink-3">{t('crash.details')}</summary>
          <pre className="mt-3 max-h-60 overflow-auto rounded-[10px] bg-sunken p-3 font-mono text-[11px] whitespace-pre-wrap break-all text-ink-2 select-text">{details}</pre>
        </details>
      </div>
    </div>
  )
}

export function PageSkeleton() {
  return (
    <div className="mx-auto w-full max-w-[760px] px-8 pt-16" aria-busy="true">
      <div className="skeleton h-10 w-2/3" />
      <div className="skeleton mt-6 h-4 w-full" />
      <div className="skeleton mt-3 h-4 w-5/6" />
      <div className="skeleton mt-3 h-4 w-4/6" />
    </div>
  )
}
