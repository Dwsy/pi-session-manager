import { useTranslation } from "react-i18next";
import { CheckSquare2, LocateFixed, Table2 } from "lucide-react";

import SearchFilterBar from "@/components/search/SearchFilterBar";
import ActiveFilterChips from "@/components/search/ActiveFilterChips";
import type { SourceFilterOption } from "@/components/tags/LabelFilter";
import type { SessionTag, Tag, DateRange } from "@/types";
import type { SessionSortBy, SessionSortOrder } from "@/types/sessionSort";

export type AppDesktopSearchBarViewMode = "list" | "project" | "app";

export interface AppDesktopSearchBarProps {
  searchQuery: string;
  onSearchChange: (query: string) => void;
  tags: Tag[];
  sessionTags: SessionTag[];
  filterTagIds: string[];
  onFilterChange: (tagIds: string[]) => void;
  sourceOptions?: SourceFilterOption[];
  selectedSourceSlugs?: string[];
  onSourceFilterChange?: (slugs: string[]) => void;
  onEnableSourceProvider?: (slug: string) => Promise<void> | void;
  modelOptions?: string[];
  selectedModel?: string;
  onModelFilterChange?: (model: string) => void;
  dateRange?: DateRange | null;
  onDateRangeChange?: (range: DateRange | null) => void;
  onCreateTag: (name: string, color: string, parentId?: string) => void;
  getDescendantIds: (tagId: string) => string[];
  totalCount?: number;
  filteredCount?: number;
  sidebarMode: AppDesktopSearchBarViewMode;
  selectedProject: string | null;
  sortBy: SessionSortBy;
  sortOrder: SessionSortOrder;
  onSortByChange: (sortBy: SessionSortBy) => void;
  onSortOrderChange: (sortOrder: SessionSortOrder) => void;
  onSelectModeTrigger?: () => void;
  onLocateCurrentSession?: () => void;
  canLocateCurrentSession?: boolean;
  /** Opens/closes the full-width project + session browser in the main pane. */
  onToggleExplorer?: () => void;
  explorerActive?: boolean;
}

function AppDesktopSearchBar({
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
  modelOptions,
  selectedModel,
  onModelFilterChange,
  dateRange,
  onDateRangeChange,
  onCreateTag,
  getDescendantIds,
  totalCount,
  filteredCount,
  sidebarMode,
  selectedProject,
  sortBy,
  sortOrder,
  onSortByChange,
  onSortOrderChange,
  onSelectModeTrigger,
  onLocateCurrentSession,
  canLocateCurrentSession = false,
  onToggleExplorer,
  explorerActive = false,
}: AppDesktopSearchBarProps) {
  const { t } = useTranslation();
  const hasVisibleSessionList =
    sidebarMode === "list" || (sidebarMode === "project" && !!selectedProject);

  return (
    <div className="flex min-w-0 flex-col">
      <div className="flex items-center gap-1.5">
        <SearchFilterBar
          searchQuery={searchQuery}
          onSearchChange={onSearchChange}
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
          placeholder={
            sidebarMode === "project" && !selectedProject
              ? t("common.searchProjectsPlaceholder")
              : undefined
          }
          compact
          className="min-w-0 flex-[0_1_220px]"
        />
        {onToggleExplorer && (
          <button
            type="button"
            onClick={onToggleExplorer}
            aria-pressed={explorerActive}
            className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border motion-color focus-ring ${
              explorerActive
                ? "border-theme-accent/40 bg-theme-accent/10 text-foreground"
                : "border-border/60 bg-secondary/40 text-muted-foreground hover:text-foreground"
            }`}
            aria-label={t("explorer.toggle", { defaultValue: "Open full list in main view" })}
            title={t("explorer.toggle", { defaultValue: "Open full list in main view" })}
          >
            <Table2 className="h-3.5 w-3.5" />
          </button>
        )}
        {onSelectModeTrigger && hasVisibleSessionList && (
          <button
            type="button"
            onClick={onSelectModeTrigger}
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-border/60 bg-secondary/40 text-muted-foreground hover:text-foreground motion-color focus-ring"
            aria-label={t("session.list.selectMode", { defaultValue: "Select mode" })}
            title={t("session.list.selectMode", { defaultValue: "Select mode" })}
          >
            <CheckSquare2 className="h-3.5 w-3.5" />
          </button>
        )}
        {onLocateCurrentSession && (
          <button
            type="button"
            onClick={onLocateCurrentSession}
            disabled={!canLocateCurrentSession}
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-border/60 bg-secondary/40 text-muted-foreground hover:text-foreground motion-color focus-ring disabled:cursor-not-allowed disabled:opacity-30"
            aria-label={t("app.sidebar.locateCurrentSession", { defaultValue: "Locate current session" })}
            title={t("app.sidebar.locateCurrentSession", { defaultValue: "Locate current session" })}
          >
            <LocateFixed className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
      <ActiveFilterChips
        filterTagIds={filterTagIds}
        tags={tags}
        selectedSourceSlugs={selectedSourceSlugs || []}
        sourceOptions={sourceOptions || []}
        selectedModel={selectedModel || ""}
        dateRange={dateRange || null}
        totalCount={totalCount}
        filteredCount={filteredCount}
        onRemoveTag={(tagId) => onFilterChange(filterTagIds.filter((id) => id !== tagId))}
        onRemoveSource={(slug) => onSourceFilterChange?.(selectedSourceSlugs?.filter((s) => s !== slug) || [])}
        onRemoveModel={() => onModelFilterChange?.("")}
        onRemoveDateRange={() => onDateRangeChange?.(null)}
        onClearAll={() => {
          onFilterChange([]);
          onSourceFilterChange?.([]);
          onModelFilterChange?.("");
          onDateRangeChange?.(null);
        }}
      />
    </div>
  );
}

export default AppDesktopSearchBar;
