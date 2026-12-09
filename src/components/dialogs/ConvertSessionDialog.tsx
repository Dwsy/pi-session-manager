import { useEffect, useMemo, useState } from 'react'
import { ArrowRightLeft, Eye, FileOutput, RefreshCw, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useIsMobile } from '@/hooks/useIsMobile'
import { useEscapeToClose } from './useEscapeToClose'
import { AgentIcon } from '@/components/session-viewer/AgentIcon'
import type {
  SessionConvertTarget,
  SessionInfo,
  SessionProviderInfo,
} from '@/types'
import { getSessionSourceTag } from '@/utils/session'
import { getSessionListDisplayName } from '@/utils/sessionDisplay'
import { getCachedSettings } from '@/utils/settingsApi'
import {
  FALLBACK_SESSION_PROVIDERS,
  listSupportedSessionProviders,
} from '@/utils/sessionProvidersApi'

interface ConvertSessionDialogProps {
  session: SessionInfo
  onConvert: (
    target: SessionConvertTarget,
    options: { dryRun: boolean; force: boolean }
  ) => Promise<void> | void
  onClose: () => void
}

const FALLBACK_TARGETS: SessionProviderInfo[] = FALLBACK_SESSION_PROVIDERS.filter(
  provider => provider.capabilities.canConvertTarget
)

export default function ConvertSessionDialog({
  session,
  onConvert,
  onClose,
}: ConvertSessionDialogProps) {
  const { t } = useTranslation()
  const isMobile = useIsMobile()
  useEscapeToClose(onClose)
  const sourceLabel = useMemo(
    () => getSessionSourceTag(session.path) || t('session.convert.unknown'),
    [session.path, t]
  )
  const [providers, setProviders] = useState<SessionProviderInfo[]>(FALLBACK_TARGETS)
  const [target, setTarget] = useState<SessionConvertTarget>('claude-code')
  const [dryRun, setDryRun] = useState(false)
  const [force, setForce] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    let cancelled = false
    listSupportedSessionProviders().then(items => {
      if (cancelled) return
      setProviders(items)
      const availableTargets = items.filter(item => item.capabilities.canConvertTarget)
      if (!availableTargets.some(item => item.slug === target) && availableTargets[0]) {
        setTarget(availableTargets[0].slug)
      }
    })
    return () => {
      cancelled = true
    }
  }, [])

  const convertTargets = useMemo(
    () => {
      const enabledExternal = new Set(
        getCachedSettings().session?.externalSessionProviders ?? []
      )
      return providers
        .filter(provider => provider.capabilities.canConvertTarget)
        .sort((a, b) => {
          if (a.slug === 'pi') return -1
          if (b.slug === 'pi') return 1
          const aEnabled = enabledExternal.has(a.slug)
          const bEnabled = enabledExternal.has(b.slug)
          if (aEnabled !== bEnabled) return aEnabled ? -1 : 1
          return a.display_name.localeCompare(b.display_name)
        })
    },
    [providers]
  )

  const handleSubmit = async () => {
    if (submitting) return
    setSubmitting(true)
    try {
      await onConvert(target, { dryRun, force })
      onClose()
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/60 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="convert-session-title"
        className={`flex max-h-[calc(100vh-2rem)] flex-col overflow-hidden rounded-md border border-border bg-background p-5 shadow-xl ${
          isMobile ? 'w-[95vw] max-w-md' : 'w-[32rem]'
        }`}
      >
        <div className="mb-4 flex shrink-0 items-center justify-between">
          <div className="flex items-center gap-2">
            <ArrowRightLeft className="h-5 w-5 text-theme-accent" />
            <h3 id="convert-session-title" className="text-lg font-semibold">
              {t('session.convert.title')}
            </h3>
          </div>
          <button
            onClick={onClose}
            className="focus-ring rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
            aria-label={t('common.close')}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="mb-4 rounded-md border border-border bg-muted/30 px-3 py-2 text-sm">
            <div className="font-medium truncate">
              {getSessionListDisplayName(session, t('session.list.untitled'))}
            </div>
            <div className="mt-1 text-xs text-muted-foreground">
              {t('session.convert.source')}: {sourceLabel}
            </div>
          </div>

          <div className="space-y-2">
            {convertTargets.map(option => (
              <button
                key={option.slug}
                type="button"
                onClick={() => setTarget(option.slug)}
                className={`focus-ring w-full rounded-md border px-3 py-2.5 text-left ${
                  target === option.slug
                    ? 'border-theme-accent/40 bg-theme-accent/10'
                    : 'border-border bg-muted/30 hover:bg-muted/50'
                }`}
              >
                <div className="flex items-center gap-2 font-medium">
                  <AgentIcon source={option.slug} size={15} />
                  <span>
                    {t(`session.convert.targets.${option.slug}`, {
                      defaultValue: option.display_name,
                    })}
                  </span>
                </div>
                <div className="mt-1 text-xs text-muted-foreground">
                  {t(`session.convert.targetDescriptions.${option.slug}`, {
                    defaultValue: option.display_name,
                  })}
                </div>
              </button>
            ))}
          </div>

          <div className="mt-4 space-y-3 rounded-md border border-border bg-muted/30 p-3">
            <label className="flex items-center gap-3 text-sm">
              <input
                type="checkbox"
                checked={dryRun}
                onChange={(event) => setDryRun(event.target.checked)}
                className="h-4 w-4 rounded border-border"
              />
              <span className="flex items-center gap-2">
                <Eye className="h-4 w-4 text-muted-foreground" />
                {t('session.convert.dryRun')}
              </span>
            </label>
            <label className="flex items-center gap-3 text-sm">
              <input
                type="checkbox"
                checked={force}
                onChange={(event) => setForce(event.target.checked)}
                className="h-4 w-4 rounded border-border"
              />
              <span className="flex items-center gap-2">
                <RefreshCw className="h-4 w-4 text-muted-foreground" />
                {t('session.convert.force')}
              </span>
            </label>
          </div>
        </div>

        <div className="mt-5 flex shrink-0 items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-2 text-sm rounded-md border border-border bg-background hover:bg-muted"
          >
            {t('common.cancel')}
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={submitting}
            className="px-3 py-2 text-sm rounded-md border border-theme-accent/40 bg-theme-accent/10 hover:bg-theme-accent/15 text-foreground inline-flex items-center gap-2 disabled:opacity-60"
          >
            <FileOutput className="h-4 w-4" />
            {submitting
              ? t('common.loading')
              : dryRun
                ? t('session.convert.previewAction')
                : t('session.convert.convertAction')}
          </button>
        </div>
      </div>
    </div>
  )
}
