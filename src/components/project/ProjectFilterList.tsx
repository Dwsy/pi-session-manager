import type { SessionInfo } from '@/types'
import { Folder, Check } from 'lucide-react'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useVirtualizer } from '@tanstack/react-virtual'
import type { RefObject } from 'react'
import { getDirectoryName } from '@/utils/sessionDisplay'
import type { PsmProjectIdentity } from '@dwsy/plugin-sdk'
import { useProjectIdentityResolver } from '@/hooks/useProjectIdentity'
import ProjectIdentityBadge from '@/components/project/ProjectIdentityBadge'

interface ProjectFilterListProps {
  sessions: SessionInfo[]
  selectedProject: string | null
  onSelectProject: (project: string | null) => void
  scrollParentRef?: RefObject<HTMLDivElement>
}

interface Project {
  dir: string
  dirName: string
  identity: PsmProjectIdentity
  sessionCount: number
  messageCount: number
  lastModified: number
}

export default function ProjectFilterList({
  sessions,
  selectedProject,
  onSelectProject,
  scrollParentRef,
}: ProjectFilterListProps) {
  const { t } = useTranslation()
  const resolveProjectIdentity = useProjectIdentityResolver()

  const projects: Project[] = useMemo(() => {
    const projectMap = sessions.reduce((acc, session) => {
      const cwd = session.cwd || t('common.unknown')
      if (!acc[cwd]) {
        acc[cwd] = []
      }
      acc[cwd].push(session)
      return acc
    }, {} as Record<string, SessionInfo[]>)

    const list = Object.entries(projectMap).map(([dir, dirSessions]) => {
      const dirName = getDirectoryName(dir)
      return {
        dir,
        dirName,
        identity: resolveProjectIdentity({ path: dir, name: dirName }),
        sessionCount: dirSessions.length,
        messageCount: dirSessions.reduce((sum, s) => sum + s.message_count, 0),
        lastModified: Math.max(...dirSessions.map(s => new Date(s.modified).getTime())),
      }
    })

    list.sort((a, b) => b.lastModified - a.lastModified)
    return list
  }, [sessions, t, resolveProjectIdentity])

  const totalSessions = sessions.length

  const virtualizer = useVirtualizer({
    count: projects.length,
    getScrollElement: () => scrollParentRef?.current ?? null,
    estimateSize: () => 52,
    overscan: 8,
  })

  const virtualItems = virtualizer.getVirtualItems()

  return (
    <div className="h-full flex flex-col">
      {/* Header */}
      <div className="px-3 py-2 text-[11px] text-muted-foreground border-b border-border/10 flex items-center justify-between">
        <span>{t('project.filter.title')}</span>
        <span className="text-muted-foreground/60">
          {projects.length} {t('project.list.projects')}
        </span>
      </div>

      {/* "All Projects" Option */}
      <button
        onClick={() => onSelectProject(null)}
        className={`w-full px-3 py-2.5 flex items-center gap-2.5 motion-color border-b border-border/10 ${
          selectedProject === null
            ? 'bg-theme-accent/10 text-foreground'
            : 'hover:bg-background/50 text-muted-foreground'
        }`}
      >
        <div className={`h-6 w-6 rounded-md flex items-center justify-center flex-shrink-0 ${
          selectedProject === null
            ? 'bg-theme-accent/20 text-theme-accent'
            : 'bg-surface border border-border/40 text-muted-foreground'
        }`}>
          <Folder className="h-3.5 w-3.5" />
        </div>
        <div className="flex-1 text-left">
          <div className="text-xs font-medium">
            {t('project.filter.allProjects')}
          </div>
          <div className="text-[10px] text-muted-foreground/70">
            {totalSessions} {t('project.list.sessions')}
          </div>
        </div>
        {selectedProject === null && (
          <Check className="h-3.5 w-3.5 text-info" />
        )}
      </button>

      {/* Project List */}
      <div className="flex-1 relative">
        <div
          className="absolute inset-0 w-full"
          style={{ height: `${virtualizer.getTotalSize()}px` }}
        >
          {virtualItems.map((virtualRow) => {
            const project = projects[virtualRow.index]
            if (!project) return null

            const isSelected = selectedProject === project.dir

            return (
              <button
                key={project.dir}
                data-index={virtualRow.index}
                ref={virtualizer.measureElement}
                onClick={() => onSelectProject(project.dir)}
                className={`w-full px-3 py-2 flex items-center gap-2.5 motion-surface motion-color text-left border-b border-border/5 ${
                  isSelected
                    ? 'bg-theme-accent/10'
                    : 'hover:bg-background/50'
                }`}
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  width: '100%',
                  transform: `translateY(${virtualRow.start}px)`,
                }}
              >
                <div className={`flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-md ${
                  isSelected
                    ? 'bg-theme-accent/20 text-theme-accent'
                    : 'border border-border/40 bg-surface'
                }`}>
                  <ProjectIdentityBadge identity={project.identity} size="sm" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className={`text-xs font-medium truncate ${
                    isSelected ? 'text-foreground' : 'text-muted-foreground'
                  }`}>
                    {project.identity.label}
                  </div>
                  <div className="flex items-center gap-2 text-[10px] text-muted-foreground/60">
                    <span>{project.sessionCount} {t('project.list.sessions')}</span>
                    <span>·</span>
                    <span>{project.messageCount} {t('session.list.messages')}</span>
                  </div>
                </div>
                {isSelected && (
                  <Check className="h-3.5 w-3.5 text-theme-accent flex-shrink-0" />
                )}
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
