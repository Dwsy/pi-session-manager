import { useEffect, useRef } from "react";
import { AlertTriangle, Terminal } from "lucide-react";
import { useTranslation } from "react-i18next";

import type { FileOperation } from "./model";

interface ReviewShellListProps {
  operations: FileOperation[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  ariaLabel: string;
}

interface ShellListItemProps {
  operation: FileOperation;
  isSelected: boolean;
  onClick: () => void;
}

/**
 * The list only has to let you pick a command; the detail panel already renders
 * the full command and its output. So each row is a single truncated line — no
 * highlighted code block, no expand/collapse affordance.
 */
function toCommandSummary(command: string) {
  return command.replace(/\s+/g, " ").trim();
}

function ShellListItem({ operation, isSelected, onClick }: ShellListItemProps) {
  const { t } = useTranslation();
  const rowRef = useRef<HTMLLIElement>(null);
  const summary = toCommandSummary(operation.filePath);

  useEffect(() => {
    if (isSelected) {
      rowRef.current?.scrollIntoView({ block: "nearest", behavior: "instant" });
    }
  }, [isSelected]);

  return (
    <li
      ref={rowRef}
      role="listitem"
      className={`group relative border-b border-border/35 last:border-b-0 ${
        isSelected
          ? "theme-accent-bg-soft text-foreground before:absolute before:inset-y-1 before:left-0 before:w-0.5 before:rounded-full before:bg-[var(--accent)]"
          : "text-foreground hover:bg-surface/45"
      }`}
      data-selected={isSelected ? "true" : "false"}
    >
      <button
        type="button"
        onClick={onClick}
        aria-current={isSelected ? "true" : undefined}
        title={summary}
        className="focus-ring block w-full px-2.5 py-2 text-left"
      >
        <span className="mb-1 flex min-w-0 items-center gap-1.5 text-[10px] text-muted-foreground">
          <Terminal
            className={`h-3 w-3 shrink-0 ${isSelected ? "theme-accent-fg" : "text-[var(--tool-color-bash)]"}`}
            aria-hidden="true"
          />
          <span className="font-mono tabular-nums">#{operation.sequence}</span>
          <span aria-hidden="true">·</span>
          <time className="truncate" dateTime={operation.timestamp}>
            {new Date(operation.timestamp).toLocaleTimeString()}
          </time>
          {operation.isError && (
            <span className="ml-auto inline-flex items-center gap-1 text-destructive">
              <AlertTriangle className="h-3 w-3" aria-hidden="true" />
              {t("components.toolCallReview.error", "Error")}
            </span>
          )}
        </span>
        <span
          data-testid="shell-command-summary"
          className="block truncate font-mono text-[11px] leading-[1.45] text-foreground/90"
        >
          {summary}
        </span>
      </button>
    </li>
  );
}

export default function ReviewShellList({
  operations,
  selectedId,
  onSelect,
  ariaLabel,
}: ReviewShellListProps) {
  return (
    <ul
      className="custom-scrollbar h-full overflow-auto overscroll-contain"
      role="list"
      aria-label={ariaLabel}
    >
      {operations.map((operation) => (
        <ShellListItem
          key={operation.id}
          operation={operation}
          isSelected={selectedId === operation.id}
          onClick={() => onSelect(operation.id)}
        />
      ))}
    </ul>
  );
}
