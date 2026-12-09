import { GitBranch, Loader2, PanelRightOpen } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import type {
  PsmCapabilityClient,
  PsmPluginCommandContext,
  PsmPluginHostContext,
  PsmPluginI18nClient,
  PsmPluginSettingsClient,
  PsmSessionReference,
} from '@dwsy/plugin-sdk'

import type { SessionEntry } from '@/types'
import { subscribeToolReview } from '@/contexts/toolReviewBus'
import { manifest } from './manifest'
import ToolCallReviewModal from './ToolCallReviewModal'
import CodeReviewPanel from './CodeReviewPanel'
import { buildToolResultByCallId, readSessionEntries } from './sessionData'
import { extractFileOperations } from './tool-review/model'

export { manifest }

const PANEL_ID = 'builtin.code-review.panel'

function optionalString(value: unknown) {
  return typeof value === 'string' && value.trim() ? value : undefined
}

function resolveSessionPath(args: Record<string, unknown>, context?: PsmPluginCommandContext) {
  return optionalString(args.sessionPath ?? args.path) ?? context?.selectedSession?.path
}

function CodeReviewPanelToggleButton({
  i18n,
  open,
  onToggle,
}: {
  i18n: PsmPluginI18nClient
  open: boolean
  onToggle: () => void
}) {
  const title = i18n.t('session.codeReview.panelTitle', 'Code Review')
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={open}
      title={title}
      aria-label={title}
      className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-border/70 bg-secondary px-2 text-xs text-muted-foreground transition-colors hover:bg-secondary-hover hover:text-foreground focus-ring"
    >
      <PanelRightOpen className="h-3.5 w-3.5" aria-hidden="true" />
      <span className="font-medium">{title}</span>
    </button>
  )
}

function CodeReviewToolbarButton({
  client,
  i18n,
  settings,
  session,
}: {
  client: PsmCapabilityClient
  i18n: PsmPluginI18nClient
  settings: PsmPluginSettingsClient
  session: PsmSessionReference
}) {
  const [open, setOpen] = useState(false)
  const [entries, setEntries] = useState<SessionEntry[]>([])
  const [hasReviewableOps, setHasReviewableOps] = useState(false)
  const [overrideEntries, setOverrideEntries] = useState<SessionEntry[] | null>(null)
  const [overrideMap, setOverrideMap] = useState<Map<string, SessionEntry> | null>(null)
  const [initialToolCallId, setInitialToolCallId] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const sessionToolResultByCallId = useMemo(
    () => buildToolResultByCallId(entries),
    [entries],
  )

  const activeEntries = overrideEntries ?? entries
  const activeToolResultByCallId = overrideMap ?? sessionToolResultByCallId

  // Pre-load entries on mount to check for reviewable operations
  useEffect(() => {
    let cancelled = false
    void (async () => {
      setLoading(true)
      try {
        const loaded = await readSessionEntries(client, session.path)
        if (cancelled) return
        setEntries(loaded)
        const map = buildToolResultByCallId(loaded)
        setHasReviewableOps(extractFileOperations(loaded, map).length > 0)
      } catch {
        if (!cancelled) setHasReviewableOps(false)
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => { cancelled = true }
  }, [client, session.path])

  const refresh = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setEntries(await readSessionEntries(client, session.path))
    } catch (loadError) {
      setEntries([])
      setError(loadError instanceof Error ? loadError.message : String(loadError))
    } finally {
      setLoading(false)
    }
  }, [client, session.path])

  useEffect(() => {
    if (!open) return
    if (overrideEntries) return
    void refresh()
  }, [open, overrideEntries, refresh])

  useEffect(() => {
    return subscribeToolReview((request) => {
      if (request.entries && request.toolResultByCallId) {
        setOverrideEntries(request.entries)
        setOverrideMap(request.toolResultByCallId)
        setInitialToolCallId(request.initialToolCallId ?? null)
        setError(null)
        setLoading(false)
        setOpen(true)
      } else if (request.sessionPath) {
        setOverrideEntries(null)
        setOverrideMap(null)
        setInitialToolCallId(request.initialToolCallId ?? null)
        setOpen(true)
      }
    })
  }, [])

  const handleClose = useCallback(() => {
    setOpen(false)
    setOverrideEntries(null)
    setOverrideMap(null)
    setInitialToolCallId(null)
  }, [])

  const title = i18n.t('session.codeReview.reviewSession', 'Review Session')
  const shortLabel = title

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOverrideEntries(null)
          setOverrideMap(null)
          setInitialToolCallId(null)
          setOpen(true)
        }}
        disabled={!hasReviewableOps || loading}
        className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-border/70 bg-secondary px-2 text-xs text-muted-foreground transition-colors hover:bg-secondary-hover hover:text-foreground focus-ring disabled:opacity-50 disabled:cursor-not-allowed"
        title={title}
        aria-label={title}
        aria-busy={loading}
      >
        {loading ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
        ) : (
          <GitBranch className="h-3.5 w-3.5" aria-hidden="true" />
        )}
        <span className="font-medium">{shortLabel}</span>
      </button>

      <ToolCallReviewModal
        sessionCwd={session.cwd ?? undefined}
        isOpen={open}
        onClose={handleClose}
        entries={activeEntries}
        toolResultByCallId={activeToolResultByCallId}
        loading={loading}
        error={error}
        initialToolCallId={initialToolCallId ?? undefined}
        diffConfig={{
          splitView: settings.get('diffView', 'split') === 'split',
          wrap: settings.get('diffWrap', false),
          expandUnchanged: settings.get('diffExpandUnchanged', false),
          lineNumbers: settings.get('diffLineNumbers', true),
          lineDiffType: settings.get('diffLineDiffType', 'words'),
          indicators: settings.get('diffIndicators', true),
        }}
      />
    </>
  )
}

export default function activate(ctx: PsmPluginHostContext) {
  async function inspect(args: Record<string, unknown>, context?: PsmPluginCommandContext) {
    const sessionPath = resolveSessionPath(args, context)
    if (!sessionPath) throw new Error('sessionPath is required')

    const entries = await readSessionEntries(ctx.psm, sessionPath)
    const toolResultByCallId = buildToolResultByCallId(entries)
    const operations = extractFileOperations(entries, toolResultByCallId)
    return {
      sessionPath,
      count: operations.length,
      operations,
    }
  }

  ctx.registerCommand({
    id: 'code-review.inspect',
    title: 'Inspect Code Review Operations',
    description: 'Extract reviewable file, shell, and task operations from the current session.',
    category: 'Code Review',
    keywords: ['code review', 'tool calls', 'changes', 'diff', '审查'],
    scope: 'session',
    run: inspect,
  })

  ctx.ui.registerSessionToolbarItem({
    id: 'builtin.code-review.toolbar',
    title: 'Code Review',
    render: (props) => (
      <CodeReviewToolbarButton
        client={ctx.psm}
        i18n={ctx.i18n}
        settings={ctx.settings}
        session={props.session}
      />
    ),
  })

  // Separate contribution for the right-side panel entry. Carrying `panelId`
  // routes it into the host's panel picker card grid (pin/unpin), which is how
  // the modal button and the side panel stay available at the same time.
  ctx.ui.registerSessionToolbarItem({
    id: 'builtin.code-review.panel-toolbar',
    title: () => ctx.i18n.t('session.codeReview.panelTitle', 'Code Review'),
    panelId: PANEL_ID,
    render: (props) => (
      <CodeReviewPanelToggleButton
        i18n={ctx.i18n}
        open={Boolean(props.panelOpen)}
        onToggle={props.togglePanel ?? (() => {})}
      />
    ),
  })

  ctx.ui.registerSessionPanel({
    id: PANEL_ID,
    title: () => ctx.i18n.t('session.codeReview.panelTitle', 'Code Review'),
    side: 'right',
    render: (props) => (
      <CodeReviewPanel
        client={ctx.psm}
        settings={ctx.settings}
        session={props.session}
        panelOpen={props.panelOpen}
        width={props.width}
        onClose={props.closePanel ?? (() => {})}
      />
    ),
  })
}
