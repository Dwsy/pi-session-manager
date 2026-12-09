import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import {
  AlertCircle,
  ChevronDown,
  ChevronRight,
  Copy,
  RefreshCw,
  Search,
  Terminal,
  X,
} from 'lucide-react'
import { invoke } from '@/transport'
import MarkdownContent from '@/components/ui/MarkdownContent'
import { useClipboard } from '@/hooks/useClipboard'
import { formatBytes, formatDate } from '@/utils/format'
import {
  buildToolUsageRows,
  countToolCalls,
  filterToolUsageRows,
} from '@/utils/system-prompt'
import type { SessionEntry, SystemPromptSnapshot } from '@/types'

interface SystemPromptDialogProps {
  isOpen: boolean
  onClose: () => void
  entries?: SessionEntry[]
  sessionPath?: string
  initialSnapshotId?: string
  initialTab?: 'prompt' | 'tools'
  initialSnapshots?: SystemPromptSnapshot[]
}

type TabType = 'prompt' | 'tools'
type LoadState = 'idle' | 'loading' | 'ready' | 'error'

const FULL_PROMPT = '__full_prompt__'
const BASE_CONTENT = '__base_content__'
const PROMPT_TAB_ID = 'system-prompt-tab'
const TOOLS_TAB_ID = 'system-tools-tab'

interface PromptBlock {
  key: string
  name: string
  text: string
  changed: boolean
}

function byteLength(value: string): number {
  return new TextEncoder().encode(value).length
}

function newestFirst(snapshots: SystemPromptSnapshot[]): SystemPromptSnapshot[] {
  return snapshots.slice().sort((a, b) => b.version - a.version)
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function SkillsContent({ text, standalone, onFilterChange }: { text: string; standalone: boolean; onFilterChange: () => void }) {
  const { t } = useTranslation()
  const skillId = useId()
  const searchRef = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const parsed = useMemo(() => {
    if (/<!DOCTYPE/i.test(text)) return null
    const doc = new DOMParser().parseFromString(text, 'application/xml')
    const root = doc.documentElement
    if (root.tagName !== 'skills' || doc.childNodes.length !== 1 || doc.querySelector('parsererror') || root.attributes.length) return null

    const nodes = Array.from(root.childNodes)
    const list = root.firstElementChild
    if (root.childElementCount !== 1 || list?.tagName !== 'available_skills') return null
    if (nodes.some((node) => node.nodeType !== Node.TEXT_NODE && node !== list)) return null
    if (list.attributes.length || Array.from(list.childNodes).some((node) =>
      node.nodeType !== Node.ELEMENT_NODE && (node.nodeType !== Node.TEXT_NODE || node.textContent?.trim()),
    )) return null

    const skills = Array.from(list.children).map((skill, index) => {
      if (skill.tagName !== 'skill' || skill.attributes.length || Array.from(skill.childNodes).some((node) =>
        node.nodeType !== Node.ELEMENT_NODE && (node.nodeType !== Node.TEXT_NODE || node.textContent?.trim()),
      )) return null
      const fields = Array.from(skill.children)
      const name = fields.find((field) => field.tagName === 'name')
      const description = fields.find((field) => field.tagName === 'description')
      const location = fields.find((field) => field.tagName === 'location')
      if (fields.length !== 3 || !name || !description || !location) return null
      if (fields.some((field) => field.attributes.length || Array.from(field.childNodes).some((node) => node.nodeType !== Node.TEXT_NODE && node.nodeType !== Node.CDATA_SECTION_NODE))) return null
      return {
        index,
        name: name.textContent ?? '',
        description: description.textContent ?? '',
        location: location.textContent ?? '',
      }
    })
    if (skills.some((skill) => skill === null)) return null
    return { nodes, list, skills: skills.filter((skill) => skill !== null) }
  }, [text])

  if (!parsed) return <pre className="whitespace-pre-wrap break-words font-mono text-sm">{text}</pre>

  const filter = query.trim().toLowerCase()
  const visibleSkills = filter ? parsed.skills.filter(({ name, description, location }) =>
    [name, description, location].some((field) => field.toLowerCase().includes(filter)),
  ) : parsed.skills
  const visibleNodes = standalone ? [parsed.list] : parsed.nodes
  const instructions = parsed.nodes.filter((node) => node !== parsed.list && node.textContent?.trim())
  const searchLabel = t('common.systemPrompt.searchSkills', 'Search skills')
  const clearLabel = t('common.clear', 'Clear')
  const updateQuery = (value: string) => {
    setQuery(value)
    if (standalone) onFilterChange()
  }

  return (
    <div>
      <div className="sticky top-0 z-10 bg-card pb-2.5 pt-1">
        <div className="flex min-h-11 items-center gap-2 rounded-md border border-border bg-background px-2.5 focus-within:border-ring md:min-h-9">
          <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <input
            ref={searchRef}
            type="search"
            value={query}
            onChange={(event) => updateQuery(event.currentTarget.value)}
            aria-label={searchLabel}
            placeholder={searchLabel}
            className="min-w-0 flex-1 bg-transparent py-2 text-[16px] text-foreground outline-none placeholder:text-foreground/65 md:text-sm [&::-webkit-search-cancel-button]:hidden"
          />
          {query && (
            <button
              type="button"
              aria-label={clearLabel}
              title={clearLabel}
              onClick={() => {
                updateQuery('')
                searchRef.current?.focus({ preventScroll: true })
              }}
              className="focus-ring grid size-9 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground md:size-7"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          )}
          <span role="status" className="shrink-0 text-right text-xs tabular-nums text-foreground/65">
            {filter
              ? t('common.systemPrompt.skillsShown', {
                  shown: visibleSkills.length,
                  total: parsed.skills.length,
                  defaultValue: '{{shown}} of {{total}}',
                })
              : t('common.systemPrompt.skillCount', {
                  count: parsed.skills.length,
                  defaultValue: '{{count}} skills',
                })}
          </span>
        </div>
      </div>
      {visibleNodes.map((node, index) => {
        if (node !== parsed.list) {
          return node.textContent?.trim() ? (
            <p key={index} className="mb-3 mt-1 whitespace-pre-wrap break-words text-xs leading-relaxed text-foreground/75">
              {node.textContent.trim()}
            </p>
          ) : null
        }
        if (visibleSkills.length === 0) {
          return (
            <p key={index} className="border-y border-border/60 px-2 py-7 text-center text-sm text-foreground/75">
              {filter
                ? t('common.systemPrompt.noMatchingSkills', 'No skills match this search')
                : t('common.systemPrompt.noSkills', 'No skills in this section')}
            </p>
          )
        }
        return (
          <ul key={index} role="list" className="divide-y divide-border/60 border-y border-border/60">
            {visibleSkills.map((skill) => (
              <li key={skill.index}>
                <details className="group open:bg-muted/25">
                  <summary
                    tabIndex={0}
                    aria-labelledby={`${skillId}-${skill.index}`}
                    className="flex min-h-11 list-none items-center gap-3 rounded-md px-2.5 py-2 hover:bg-muted/45 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-ring group-open:bg-muted/25 [&::-webkit-details-marker]:hidden"
                  >
                    <span className="grid min-w-0 flex-1 gap-0.5 md:grid-cols-[minmax(0,30%)_minmax(0,1fr)] md:items-baseline md:gap-4 group-open:md:grid-cols-1">
                      <span
                        id={`${skillId}-${skill.index}`}
                        title={skill.name}
                        className="truncate font-mono text-[13px] font-semibold leading-5 text-foreground group-open:whitespace-pre-wrap group-open:break-all"
                      >
                        {skill.name}
                      </span>
                      <span className="line-clamp-1 min-w-0 break-words text-[13px] leading-5 text-foreground/70 group-open:hidden">
                        {skill.description}
                      </span>
                    </span>
                    <ChevronRight className="size-4 shrink-0 text-muted-foreground group-open:rotate-90 group-open:text-foreground/80" aria-hidden="true" />
                  </summary>
                  <div className="space-y-2 px-2.5 pb-3 pt-1.5">
                    <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground">{skill.description}</p>
                    {skill.location && (
                      <code className="block whitespace-pre-wrap break-all font-mono text-xs leading-5 text-foreground/70">{skill.location}</code>
                    )}
                  </div>
                </details>
              </li>
            ))}
          </ul>
        )
      })}
      {standalone && instructions.length > 0 && (
        <details className="group mt-2.5">
          <summary tabIndex={0} className="focus-ring flex min-h-8 w-fit list-none items-center gap-1.5 rounded-md px-1.5 py-1 text-xs text-foreground/70 hover:bg-muted hover:text-foreground [&::-webkit-details-marker]:hidden">
            {t('common.systemPrompt.skillInstructions', 'Prompt instructions')}
            <ChevronRight className="size-3.5 shrink-0 group-open:rotate-90" aria-hidden="true" />
          </summary>
          <div className="space-y-2 px-2 pb-2 pt-1.5">
            {instructions.map((node, index) => (
              <p key={index} className="whitespace-pre-wrap break-words text-xs leading-relaxed text-foreground/75">
                {node.textContent?.trim()}
              </p>
            ))}
          </div>
        </details>
      )}
    </div>
  )
}

function SystemPromptDialog({ isOpen, onClose, entries = [], sessionPath, initialSnapshotId, initialTab = 'prompt', initialSnapshots }: SystemPromptDialogProps) {
  const { t } = useTranslation()
  const { copyText } = useClipboard()
  const titleId = useId()
  const dialogRef = useRef<HTMLDivElement>(null)
  const closeButtonRef = useRef<HTMLButtonElement>(null)
  const scrollPaneRef = useRef<HTMLDivElement>(null)
  const loadTokenRef = useRef(0)

  const [activeTab, setActiveTab] = useState<TabType>('prompt')
  const [loadState, setLoadState] = useState<LoadState>('idle')
  const [error, setError] = useState<string | null>(null)
  const [snapshots, setSnapshots] = useState<SystemPromptSnapshot[]>([])
  const [fallbackPrompt, setFallbackPrompt] = useState('')
  const [selectedVersion, setSelectedVersion] = useState<number | null>(null)
  const [selectedBlockKey, setSelectedBlockKey] = useState(FULL_PROMPT)
  const [toolQuery, setToolQuery] = useState('')
  const [expandedTools, setExpandedTools] = useState<Set<string>>(new Set())
  const [reloadKey, setReloadKey] = useState(0)

  const activeSnapshot = useMemo(() => {
    if (snapshots.length === 0) return null
    return snapshots.find((snapshot) => snapshot.version === selectedVersion) ?? snapshots[0]
  }, [snapshots, selectedVersion])

  const promptBlocks = useMemo<PromptBlock[]>(() => {
    if (!activeSnapshot) return []
    const blocks: PromptBlock[] = []
    if (activeSnapshot.content) {
      blocks.push({
        key: BASE_CONTENT,
        name: t('common.systemPrompt.baseContent', 'Base content'),
        text: activeSnapshot.content,
        changed: false,
      })
    }
    for (const section of activeSnapshot.sections) {
      blocks.push({
        key: `section:${section.name}`,
        name: section.name,
        text: section.text,
        changed: activeSnapshot.version > 1 && activeSnapshot.changedSections.includes(section.name),
      })
    }
    return blocks
  }, [activeSnapshot, t])

  const toolCallCounts = useMemo(
    () => (isOpen ? countToolCalls(entries) : new Map<string, number>()),
    [entries, isOpen],
  )

  const toolRows = useMemo(
    () => buildToolUsageRows(activeSnapshot?.tools ?? [], toolCallCounts),
    [activeSnapshot, toolCallCounts],
  )

  const visibleToolRows = useMemo(
    () => filterToolUsageRows(toolRows, toolQuery),
    [toolRows, toolQuery],
  )

  const toolSummary = useMemo(() => {
    const declared = toolRows.filter((row) => row.declared).length
    const used = toolRows.filter((row) => row.calls > 0).length
    const calls = toolRows.reduce((sum, row) => sum + row.calls, 0)
    return { declared, used, calls }
  }, [toolRows])

  useEffect(() => {
    if (!isOpen) return
    setActiveTab(initialTab)
    setSelectedVersion(null)
    setSelectedBlockKey(FULL_PROMPT)
    setToolQuery('')
    setExpandedTools(new Set())
  }, [isOpen, sessionPath, initialSnapshotId, initialTab])

  useEffect(() => {
    if (!isOpen) return

    const token = ++loadTokenRef.current
    let cancelled = false
    const isStale = () => cancelled || token !== loadTokenRef.current

    const load = async () => {
      setLoadState('loading')
      setError(null)

      if (!sessionPath) {
        try {
          const prompt = await invoke<string>('get_system_prompt')
          if (isStale()) return
          setSnapshots([])
          setFallbackPrompt(prompt ?? '')
          setLoadState('ready')
        } catch (loadError) {
          if (isStale()) return
          setSnapshots([])
          setFallbackPrompt('')
          setLoadState('error')
          setError(errorMessage(loadError))
        }
        return
      }

      try {
        const list = initialSnapshots ?? await invoke<SystemPromptSnapshot[]>('get_session_system_prompt_snapshots', { path: sessionPath })
        if (isStale()) return
        if (list.length > 0) {
          const ordered = newestFirst(list)
          setSnapshots(ordered)
          setFallbackPrompt('')
          setSelectedVersion(ordered.find((snapshot) => snapshot.id === initialSnapshotId)?.version ?? ordered[0].version)
          setLoadState('ready')
          return
        }
      } catch {
        // Older backends and demo transports may not expose snapshot replay.
        // The generated-prompt fallback below still fills the prompt tab.
      }

      try {
        const prompt = await invoke<string>('get_session_system_prompt', { path: sessionPath })
        if (isStale()) return
        setSnapshots([])
        setSelectedVersion(null)
        setFallbackPrompt(prompt ?? '')
        setLoadState('ready')
      } catch (loadError) {
        if (isStale()) return
        setSnapshots([])
        setFallbackPrompt('')
        setLoadState('error')
        setError(errorMessage(loadError))
      }
    }

    void load()

    return () => {
      cancelled = true
    }
  }, [isOpen, sessionPath, reloadKey, initialSnapshotId, initialSnapshots])

  useEffect(() => {
    if (!isOpen) return
    if (selectedBlockKey !== FULL_PROMPT && !promptBlocks.some((block) => block.key === selectedBlockKey)) {
      setSelectedBlockKey(FULL_PROMPT)
    }
  }, [isOpen, promptBlocks, selectedBlockKey])

  const resetScroll = useCallback(() => {
    if (scrollPaneRef.current) scrollPaneRef.current.scrollTop = 0
  }, [])

  useLayoutEffect(resetScroll, [resetScroll, activeSnapshot, activeTab, isOpen, loadState, selectedBlockKey])

  useEffect(() => {
    if (!isOpen) return
    const handleKey = (event: KeyboardEvent) => {
      if (event.isComposing || event.keyCode === 229 || document.querySelector('.mermaid-fullscreen')) return
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopImmediatePropagation()
        onClose()
      }
      if (event.key !== 'Tab' || !dialogRef.current) return

      const dialog = dialogRef.current
      const focusable = Array.from(dialog.querySelectorAll<HTMLElement>(
        'button:not(:disabled), input:not(:disabled), select:not(:disabled), a[href], summary, [tabindex]',
      )).filter((element) => element.tabIndex >= 0 && element.getClientRects().length > 0)
      const active = document.activeElement
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (!dialog.contains(active) || active === (event.shiftKey ? first : last)) {
        event.preventDefault()
        const target = event.shiftKey ? last : first
        target?.focus()
      }
    }
    window.addEventListener('keydown', handleKey, true)
    return () => window.removeEventListener('keydown', handleKey, true)
  }, [isOpen, onClose])

  useEffect(() => {
    if (!isOpen) return
    const previousFocus = document.activeElement
    closeButtonRef.current?.focus({ preventScroll: true })
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previousOverflow
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) {
        previousFocus.focus({ preventScroll: true })
      }
    }
  }, [isOpen])

  const copy = useCallback(
    (text: string) => {
      void copyText(text)
    },
    [copyText],
  )

  const toggleTool = useCallback((name: string) => {
    setExpandedTools((previous) => {
      const next = new Set(previous)
      if (next.has(name)) {
        next.delete(name)
      } else {
        next.add(name)
      }
      return next
    })
  }, [])

  if (!isOpen) return null

  const fullPrompt = activeSnapshot?.prompt ?? fallbackPrompt
  const removedSections = activeSnapshot?.removedSections ?? []
  const removedTools = activeSnapshot?.toolsRemoved ?? []
  const selectedBlock = promptBlocks.find((block) => block.key === selectedBlockKey) ?? null
  const showVersionBar = loadState === 'ready' && activeSnapshot !== null

  const sectionPicker = (
    <div className="relative min-w-0 flex-1 md:hidden">
      <select
        value={selectedBlockKey}
        aria-label={t('common.systemPrompt.sections', 'Sections')}
        onChange={(event) => setSelectedBlockKey(event.currentTarget.value)}
        className="focus-ring h-9 w-full appearance-none truncate rounded-md border border-border bg-card pl-2.5 pr-8 text-sm text-foreground"
      >
        <option value={FULL_PROMPT}>{t('common.systemPrompt.fullPrompt', 'Full prompt')}</option>
        {promptBlocks.map((block) => (
          <option key={block.key} value={block.key}>{block.name}</option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
    </div>
  )

  const renderBlockHeader = (block: PromptBlock, standalone = false) => (
    <div className={`flex min-w-0 items-center gap-2 ${standalone ? 'shrink-0 md:flex-1' : 'mb-2 border-b border-border/70 pb-1.5'}`}>
      <h3
        className={`min-w-0 font-mono text-sm font-semibold leading-6 text-foreground ${standalone ? 'sr-only md:not-sr-only md:truncate md:text-base' : 'truncate'}`}
        title={block.name}
      >
        {block.name}
      </h3>
      {block.changed && (
        <span className="shrink-0 text-xs text-emerald-700 dark:text-emerald-300">
          {t('common.systemPrompt.changed', 'Changed')}
        </span>
      )}
      <span className="ml-auto shrink-0 font-mono text-[11px] tabular-nums text-foreground/65">
        {formatBytes(byteLength(block.text))}
      </span>
      {block.text && (
        <button
          type="button"
          onClick={() => copy(block.text)}
          className="focus-ring grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
          title={t('common.systemPrompt.copy', 'Copy')}
          aria-label={`${t('common.systemPrompt.copy', 'Copy')} ${block.name}`}
        >
          <Copy className="size-4" aria-hidden="true" />
        </button>
      )}
    </div>
  )

  const renderBlockContent = (block: PromptBlock) => {
    if (!block.text) {
      return <div className="text-xs text-muted-foreground">{t('common.systemPrompt.emptySection', 'Empty section')}</div>
    }
    if (block.name === 'skills') {
      return (
        <SkillsContent
          key={`${activeSnapshot?.id}-${activeSnapshot?.version}-${selectedBlockKey}`}
          text={block.text}
          standalone={selectedBlock?.key === block.key}
          onFilterChange={resetScroll}
        />
      )
    }
    return <MarkdownContent content={block.text} className="text-sm" />
  }

  const promptPane = (
    <div className="flex min-h-0 flex-1 flex-col md:flex-row">
      <aside
        aria-label={t('common.systemPrompt.sections', 'Sections')}
        className="custom-scrollbar hidden w-44 shrink-0 flex-col overflow-y-auto border-r border-border/70 bg-muted/25 p-2.5 md:flex lg:w-52"
      >
        <button
          type="button"
          onClick={() => setSelectedBlockKey(FULL_PROMPT)}
          aria-pressed={selectedBlockKey === FULL_PROMPT}
          className={`focus-ring mb-2 flex min-h-9 w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-xs ${
            selectedBlockKey === FULL_PROMPT
              ? 'bg-theme-accent/[0.12] font-semibold text-foreground'
              : 'text-foreground/70 hover:bg-muted hover:text-foreground'
          }`}
        >
          <Terminal className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate">{t('common.systemPrompt.fullPrompt', 'Full prompt')}</span>
          <span className="shrink-0 font-mono text-[11px] font-normal tabular-nums text-foreground/60">{formatBytes(byteLength(fullPrompt))}</span>
        </button>

        {promptBlocks.map((block, index) => (
          <button
            key={block.key}
            type="button"
            onClick={() => setSelectedBlockKey(block.key)}
            aria-pressed={selectedBlockKey === block.key}
            title={block.name}
            className={`focus-ring flex min-h-9 w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-xs ${
              selectedBlockKey === block.key
                ? 'bg-theme-accent/[0.12] font-semibold text-foreground'
                : 'text-foreground/70 hover:bg-muted hover:text-foreground'
            }`}
          >
            {block.changed ? (
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" aria-hidden="true" />
            ) : (
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-border" aria-hidden="true" />
            )}
            <span className="min-w-0 flex-1 truncate font-mono">{block.name || `${index + 1}`}</span>
            <span className="shrink-0 font-mono text-[11px] font-normal tabular-nums text-foreground/60">{formatBytes(byteLength(block.text))}</span>
          </button>
        ))}

        {removedSections.length > 0 && (
          <div className="mt-2 border-t border-border/60 pt-2">
            <div className="px-2 pb-1 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
              {t('common.systemPrompt.removedInVersion', 'Removed in this version')}
            </div>
            {removedSections.map((name) => (
              <div key={name} className="truncate px-2 py-1 font-mono text-[11px] text-muted-foreground line-through" title={name}>
                {name}
              </div>
            ))}
          </div>
        )}
      </aside>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {loadState === 'ready' && promptBlocks.length > 0 && (
          <div className={`flex shrink-0 items-center gap-2 px-3 pb-1 pt-2 sm:px-5 md:px-6 md:pt-4 ${selectedBlock ? '' : 'md:hidden'}`}>
            {sectionPicker}
            {selectedBlock && renderBlockHeader(selectedBlock, true)}
          </div>
        )}

        <div
          ref={scrollPaneRef}
          role="region"
          aria-label={selectedBlock?.name ?? t('common.systemPrompt.fullPrompt', 'Full prompt')}
          tabIndex={0}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain scroll-pb-2 scroll-pt-16 custom-scrollbar px-3 pb-4 pt-1.5 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring sm:px-5 md:px-6 md:pb-6"
        >
          {loadState === 'loading' ? (
            <div className="flex items-center justify-center py-12 text-sm text-muted-foreground">
              {t('common.loading', 'Loading...')}
            </div>
          ) : loadState === 'error' ? (
            <div role="alert" className="rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-300">
              <div className="flex items-start gap-2">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <div>{t('common.systemPrompt.loadFailed', 'Failed to load system prompt')}</div>
                  {error && <div className="mt-1 break-words font-mono text-[10px] opacity-80">{error}</div>}
                </div>
                <button
                  type="button"
                  onClick={() => setReloadKey((key) => key + 1)}
                  className="ml-auto inline-flex shrink-0 items-center gap-1 rounded border border-red-500/30 px-2 py-1 hover:bg-red-500/10"
                >
                  <RefreshCw className="h-3 w-3" aria-hidden="true" />
                  {t('common.systemPrompt.retry', 'Retry')}
                </button>
              </div>
            </div>
          ) : !fullPrompt ? (
            <div className="py-8 text-center text-sm text-muted-foreground">
              {t('common.systemPrompt.noPrompt', 'No system prompt configured')}
            </div>
          ) : (
            <>
              {!activeSnapshot && (
                <div className="mb-4 rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
                  {t(
                    'common.systemPrompt.generatedFallback',
                    'No recorded system message. Showing the prompt generated for this session.',
                  )}
                </div>
              )}
              {activeSnapshot ? (
                selectedBlock ? (
                  renderBlockContent(selectedBlock)
                ) : (
                  promptBlocks.map((block) => (
                    <section key={block.key} className="mb-7 last:mb-0">
                      {renderBlockHeader(block)}
                      {renderBlockContent(block)}
                    </section>
                  ))
                )
              ) : (
                <MarkdownContent content={fallbackPrompt} className="text-sm" />
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )

  const toolsPane = (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 flex-col gap-2.5 border-b border-border/70 px-3 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5 md:px-6">
        <div className="min-w-0">
          <div className="text-xs leading-5 text-foreground/70">
            {t('common.systemPrompt.toolsSummary', {
              declared: toolSummary.declared,
              used: toolSummary.used,
              calls: toolSummary.calls,
              defaultValue: '{{declared}} declared · {{used}} used · {{calls}} calls',
            })}
          </div>
        </div>
        <div className="relative w-full sm:w-60 sm:shrink-0">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <input
            value={toolQuery}
            onChange={(event) => setToolQuery(event.currentTarget.value)}
            aria-label={t('common.systemPrompt.searchTools', 'Filter tools')}
            placeholder={t('common.systemPrompt.searchTools', 'Filter tools')}
            className="focus-ring h-11 w-full rounded-md border border-border bg-background pl-9 pr-3 text-[16px] text-foreground placeholder:text-foreground/65 md:h-9 md:text-sm"
          />
        </div>
      </div>

      <div ref={scrollPaneRef} className="custom-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 sm:px-5 md:px-6">
        {removedTools.length > 0 && (
          <div className="mb-3 border-b border-border/60 pb-2">
            <div className="mb-1.5 text-xs text-muted-foreground">
              {t('common.systemPrompt.removedInVersion', 'Removed in this version')}
            </div>
            <div className="flex flex-wrap gap-1">
              {removedTools.map((name) => (
                <span key={name} className="mr-2 font-mono text-xs text-muted-foreground line-through">
                  {name}
                </span>
              ))}
            </div>
          </div>
        )}

        {visibleToolRows.length === 0 ? (
          <div className="py-8 text-center text-sm text-muted-foreground">
            {toolQuery
              ? t('common.systemPrompt.noMatchingTools', 'No tools match this filter')
              : t('common.systemPrompt.noToolsUsed', 'No tools used in this session')}
          </div>
        ) : (
          <div className="divide-y divide-border/60 border-y border-border/60">
            {visibleToolRows.map((row) => {
              const expanded = expandedTools.has(row.name)
              const expandable = Boolean(row.description || row.parameters != null)
              const addedThisVersion = (activeSnapshot?.version ?? 0) > 1 && (activeSnapshot?.toolsAdded.includes(row.name) ?? false)

              return (
                <div key={row.name} className={expanded ? 'bg-muted/25' : undefined}>
                  <button
                    type="button"
                    onClick={expandable ? () => toggleTool(row.name) : undefined}
                    disabled={!expandable}
                    aria-expanded={expandable ? expanded : undefined}
                    className={`flex w-full items-start gap-3 rounded-md px-2.5 py-2.5 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-ring ${expandable ? 'hover:bg-muted/40' : 'cursor-default'}`}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-1.5">
                        <span className="break-all font-mono text-xs font-semibold text-foreground">{row.name}</span>
                        {!row.declared && (
                          <span className="text-xs text-amber-700 dark:text-amber-300">
                            {t('common.systemPrompt.notDeclared', 'Not declared')}
                          </span>
                        )}
                        {addedThisVersion && (
                          <span className="text-xs text-sky-700 dark:text-sky-300">
                            {t('common.systemPrompt.addedInVersion', 'Added in this version')}
                          </span>
                        )}
                        <span className="ml-auto whitespace-nowrap text-xs tabular-nums text-muted-foreground">
                          {row.calls > 0
                            ? t('common.systemPrompt.callsCount', {
                                count: row.calls,
                                defaultValue: '{{count}} calls',
                              })
                            : t('common.systemPrompt.unused', 'Unused')}
                        </span>
                      </span>
                      {row.description && (
                        <span className={`mt-1 block text-xs text-muted-foreground ${expanded ? 'whitespace-pre-wrap' : 'line-clamp-2'}`}>
                          {row.description}
                        </span>
                      )}
                      {!row.description && row.declared && (
                        <span className="mt-1 block text-xs italic text-muted-foreground">
                          {t('common.systemPrompt.noDescription', 'No description')}
                        </span>
                      )}
                    </span>
                    {expandable && (
                      <span className="mt-1 shrink-0 text-muted-foreground" aria-hidden="true">
                        {expanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                      </span>
                    )}
                  </button>

                  {expanded && row.parameters != null && (
                    <div className="px-2.5 pb-3">
                      <div className="mb-1 text-xs text-muted-foreground">
                        {t('common.systemPrompt.parameters', 'Parameters')}
                      </div>
                      <pre className="custom-scrollbar max-h-64 overflow-auto whitespace-pre-wrap break-words rounded bg-background p-2 font-mono text-xs leading-5 text-foreground">
                        {JSON.stringify(row.parameters, null, 2)}
                      </pre>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )

  const dialog = (
    <div
      className="motion-overlay-enter fixed inset-0 z-50 flex h-full items-center justify-center bg-black/50 p-2 supports-[height:100dvh]:h-[100dvh] sm:p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="motion-overlay-surface-enter flex h-full max-h-[840px] w-full max-w-[1000px] flex-col overflow-hidden rounded-lg border border-border bg-card shadow-xl sm:h-[92%]"
      >
        <div className="grid shrink-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 border-b border-border/75 px-3 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:gap-x-4 sm:px-5">
          <h2 id={titleId} className="flex min-h-11 min-w-0 items-center py-1 text-sm font-semibold leading-5 text-foreground">
            {t('common.systemPrompt.title', 'System prompt & tools')}
          </h2>

          <div
            role="tablist"
            aria-label={t('common.systemPrompt.title', 'System prompt & tools')}
            className="col-span-2 row-start-2 grid min-w-0 grid-cols-2 sm:col-span-1 sm:col-start-2 sm:row-start-1 sm:flex"
            onKeyDown={(event) => {
              let nextTab: TabType
              switch (event.key) {
                case 'ArrowLeft':
                case 'ArrowRight':
                  nextTab = activeTab === 'prompt' ? 'tools' : 'prompt'
                  break
                case 'Home':
                  nextTab = 'prompt'
                  break
                case 'End':
                  nextTab = 'tools'
                  break
                default:
                  return
              }
              event.preventDefault()
              event.stopPropagation()
              setActiveTab(nextTab)
              event.currentTarget.querySelector<HTMLElement>(nextTab === 'prompt' ? `#${PROMPT_TAB_ID}` : `#${TOOLS_TAB_ID}`)?.focus()
            }}
          >
            <button
              type="button"
              role="tab"
              id={PROMPT_TAB_ID}
              tabIndex={activeTab === 'prompt' ? 0 : -1}
              aria-selected={activeTab === 'prompt'}
              aria-controls="system-prompt-panel"
              onClick={() => setActiveTab('prompt')}
              className={`flex min-h-10 min-w-0 items-center justify-center gap-1.5 border-b-2 px-2 pt-0.5 text-xs focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-ring sm:min-h-12 sm:px-3 ${
                activeTab === 'prompt'
                  ? 'border-theme-accent font-semibold text-foreground'
                  : 'border-transparent text-foreground/70 hover:bg-muted/50 hover:text-foreground'
              }`}
            >
              <span className="min-w-0 truncate">{t('common.systemPrompt.systemPrompt', 'System Prompt')}</span>
            </button>
            <button
              type="button"
              role="tab"
              id={TOOLS_TAB_ID}
              tabIndex={activeTab === 'tools' ? 0 : -1}
              aria-selected={activeTab === 'tools'}
              aria-controls="system-tools-panel"
              onClick={() => setActiveTab('tools')}
              className={`flex min-h-10 min-w-0 items-center justify-center gap-1.5 border-b-2 px-2 pt-0.5 text-xs focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-ring sm:min-h-12 sm:px-3 ${
                activeTab === 'tools'
                  ? 'border-theme-accent font-semibold text-foreground'
                  : 'border-transparent text-foreground/70 hover:bg-muted/50 hover:text-foreground'
              }`}
            >
              <span className="min-w-0 truncate">{t('common.systemPrompt.toolsUsed', 'Tools Used')}</span>
              <span className="shrink-0 text-[11px] tabular-nums text-foreground/65">
                {toolRows.length}
              </span>
            </button>
          </div>

          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            className="focus-ring col-start-2 row-start-1 grid size-10 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground sm:col-start-3 sm:size-8"
            aria-label={t('common.close', 'Close')}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {showVersionBar && activeSnapshot && (
          <div className="flex shrink-0 items-center gap-2 border-b border-border/75 px-3 py-1 text-xs sm:px-5">
            <span className="shrink-0 text-foreground/65">{t('common.systemPrompt.version', 'Version')}</span>
            {snapshots.length > 1 ? (
              <div className="relative min-w-0">
                <select
                  value={activeSnapshot.version}
                  aria-label={t('common.systemPrompt.version', 'Version')}
                  onChange={(event) => {
                    setSelectedVersion(Number(event.currentTarget.value))
                    setSelectedBlockKey(FULL_PROMPT)
                  }}
                  className="focus-ring h-8 max-w-full appearance-none truncate rounded-md border border-border/80 bg-card pl-2.5 pr-7 font-mono text-xs text-foreground"
                >
                  {snapshots.map((snapshot) => (
                    <option key={`${snapshot.id}-${snapshot.version}`} value={snapshot.version}>
                      v{snapshot.version} · {formatDate(snapshot.timestamp)}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-2 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              </div>
            ) : (
              <span className="min-w-0 truncate font-mono text-xs text-foreground/75">
                v{activeSnapshot.version} · {formatDate(activeSnapshot.timestamp)}
              </span>
            )}
            <span className="ml-auto min-w-0 truncate text-right text-[11px] tabular-nums text-foreground/65">
              {formatBytes(byteLength(activeSnapshot.prompt))} ·{' '}
              {t('common.systemPrompt.sectionCount', {
                count: promptBlocks.length,
                defaultValue: '{{count}} sections',
              })}
            </span>
            <button
              type="button"
              onClick={() => copy(activeSnapshot.prompt)}
              className="focus-ring grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
              title={t('common.systemPrompt.copy', 'Copy')}
              aria-label={`${t('common.systemPrompt.copy', 'Copy')} ${t('common.systemPrompt.fullPrompt', 'Full prompt')}`}
            >
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        {activeTab === 'prompt' ? (
          <div role="tabpanel" id="system-prompt-panel" aria-labelledby={PROMPT_TAB_ID} className="flex min-h-0 flex-1 flex-col">
            {promptPane}
          </div>
        ) : (
          <div role="tabpanel" id="system-tools-panel" aria-labelledby={TOOLS_TAB_ID} className="flex min-h-0 flex-1 flex-col">
            {toolsPane}
          </div>
        )}
      </div>
    </div>
  )

  if (typeof document === 'undefined') return null
  return createPortal(dialog, document.body)
}

export default SystemPromptDialog
