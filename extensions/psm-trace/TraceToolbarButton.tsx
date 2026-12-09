import { Workflow } from 'lucide-react'
import type { PsmPluginI18nClient } from '@dwsy/plugin-sdk'

interface TraceToolbarButtonProps {
  i18n: PsmPluginI18nClient
  open: boolean
  onToggle: () => void
}

export default function TraceToolbarButton({ i18n, open, onToggle }: TraceToolbarButtonProps) {
  const label = i18n.t('trace.toggle', 'Trace mode')

  return (
    <button
      type="button"
      onClick={onToggle}
      className={`p-1.5 text-xs rounded border transition-colors ${
        open
          ? 'border-theme-accent/40 bg-theme-accent/[0.14] text-theme-accent'
          : 'border-border/70 bg-secondary hover:bg-secondary-hover text-muted-foreground hover:text-foreground'
      }`}
      title={label}
      aria-label={label}
      aria-pressed={open}
    >
      <Workflow className="h-3.5 w-3.5" />
    </button>
  )
}
