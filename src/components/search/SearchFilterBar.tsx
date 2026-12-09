import { useState, useRef, useEffect, useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { Search, X } from 'lucide-react'
import LabelFilter, { type SourceFilterOption } from '@/components/tags/LabelFilter'
import CompositionInput from '@/components/ui/CompositionInput'
import type { Tag, SessionTag, DateRange } from '@/types'
import type { SessionSortBy, SessionSortOrder } from '@/types/sessionSort'

interface SearchFilterBarProps {
  searchQuery: string
  onSearchChange: (query: string) => void
  tags: Tag[]
  sessionTags: SessionTag[]
  filterTagIds: string[]
  onFilterChange: (tagIds: string[]) => void
  sourceOptions?: SourceFilterOption[]
  selectedSourceSlugs?: string[]
  onSourceFilterChange?: (slugs: string[]) => void
  onEnableSourceProvider?: (slug: string) => Promise<void> | void
  modelOptions?: string[]
  selectedModel?: string
  onModelFilterChange?: (model: string) => void
  dateRange?: DateRange | null
  onDateRangeChange?: (range: DateRange | null) => void
  sortBy?: SessionSortBy
  sortOrder?: SessionSortOrder
  onSortByChange?: (sortBy: SessionSortBy) => void
  onSortOrderChange?: (sortOrder: SessionSortOrder) => void
  onCreateTag?: (name: string, color: string, parentId?: string) => void
  getDescendantIds: (tagId: string) => string[]
  placeholder?: string
  compact?: boolean
  className?: string
}

export default function SearchFilterBar({
  searchQuery,
  onSearchChange,
  tags,
  sessionTags,
  filterTagIds,
  onFilterChange,
  sourceOptions,
  selectedSourceSlugs,
  onSourceFilterChange,
  onEnableSourceProvider,
  modelOptions = [],
  selectedModel,
  onModelFilterChange,
  dateRange,
  onDateRangeChange,
  sortBy,
  sortOrder,
  onSortByChange,
  onSortOrderChange,
  onCreateTag,
  getDescendantIds,
  placeholder,
  compact = false,
  className = '',
}: SearchFilterBarProps) {
  const { t } = useTranslation()
  const [focused, setFocused] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const handleClear = useCallback(() => {
    onSearchChange('')
    inputRef.current?.focus()
  }, [onSearchChange])

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.defaultPrevented) {
        return
      }

      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'f') {
        const active = document.activeElement
        const isThisInputFocused = active === inputRef.current

        e.preventDefault()

        if (isThisInputFocused) {
          // Already focused on this search input - blur to close
          inputRef.current?.blur()
        } else {
          // Focus this search input
          inputRef.current?.focus()
        }
      }
    }
    document.addEventListener('keydown', handler, { capture: true })
    return () => document.removeEventListener('keydown', handler, { capture: true })
  }, [])

  return (
    <div className={`flex items-center gap-1.5 ${className}`}>
      <div
        className={`flex items-center gap-1.5 flex-1 min-w-0 rounded-md motion-surface motion-color ${
          compact ? 'px-1.5 py-1' : 'px-2 py-1.5'
        } ${
          focused
            ? 'bg-secondary ring-1 ring-theme-accent/40'
            : 'bg-secondary/50 hover:bg-secondary/80'
        }`}
      >
        <Search className={`${compact ? 'h-3 w-3' : 'h-3.5 w-3.5'} text-muted-foreground/50 shrink-0`} />
        <CompositionInput
          ref={inputRef}
          type="text"
          value={searchQuery}
          onChange={onSearchChange}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholder={placeholder || t('common.searchPlaceholder')}
          className={`flex-1 min-w-0 bg-transparent outline-none placeholder:text-muted-foreground/40 ${
            compact ? 'text-[11px]' : 'text-[12px]'
          }`}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              onSearchChange('')
              inputRef.current?.blur()
            }
          }}
        />
        {searchQuery && (
          <button
            onClick={handleClear}
            aria-label={t('search.clearAll', 'Clear search (Esc)')}
            className="p-0.5 rounded hover:bg-foreground/10 text-muted-foreground/50 hover:text-muted-foreground motion-color motion-press focus-ring"
          >
            <X className={`${compact ? 'h-2.5 w-2.5' : 'h-3 w-3'}`} />
          </button>
        )}
      </div>
      {(tags.length > 0 || modelOptions.length > 0 || onDateRangeChange || onSortByChange) && (
        <LabelFilter
          tags={tags}
          sessionTags={sessionTags}
          filterTagIds={filterTagIds}
          onFilterChange={onFilterChange}
          sourceOptions={sourceOptions}
          selectedSourceSlugs={selectedSourceSlugs}
          onSourceFilterChange={onSourceFilterChange}
          onEnableSourceProvider={onEnableSourceProvider}
          modelOptions={modelOptions}
          selectedModel={selectedModel}
          onModelFilterChange={onModelFilterChange}
          dateRange={dateRange}
          onDateRangeChange={onDateRangeChange}
          sortBy={sortBy}
          sortOrder={sortOrder}
          onSortByChange={onSortByChange}
          onSortOrderChange={onSortOrderChange}
          onCreateTag={onCreateTag}
          getDescendantIds={getDescendantIds}
        />
      )}
    </div>
  )
}
