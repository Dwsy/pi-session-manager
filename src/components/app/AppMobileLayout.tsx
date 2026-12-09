import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode, RefObject } from "react";
import {
  Check,
  Database,
  FolderOpen,
  LayoutDashboard,
  List,
  MoreHorizontal,
  Settings,
  X,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import ConnectionBanner from "@/components/ConnectionBanner";
import { triggerHaptic } from "@/utils/haptics";
import type { SessionInfo } from "@/types";
import AppViewIcon from "./AppViewIcon";

export type MobileTab =
  | "list"
  | "projects"
  | "dashboard"
  | "settings"
  | `app:${string}`;

export interface AppMobileAppViewItem {
  id: string;
  tabId: MobileTab;
  label: string;
  icon?: string;
}

export interface AppMobileLayoutProps {
  selectedSession: SessionInfo | null;
  mobileViewerRef: RefObject<HTMLDivElement>;
  mobileTab: MobileTab;
  onMobileTabChange: (tab: MobileTab) => void;
  renderSessionViewer: () => ReactNode;
  renderSessionList: () => ReactNode;
  renderProjectList: () => ReactNode;
  appViewItems?: AppMobileAppViewItem[];
  renderAppView: (viewId: string) => ReactNode;
  renderDashboard: () => ReactNode;
  renderSettings: () => ReactNode;
  routeSessionPending?: boolean;
  renderRouteSessionPending?: () => ReactNode;
  showDashboardTab?: boolean;
  settingsLabel?: string;
  settingsIcon?: ReactNode;
  settingsActionOnly?: boolean;
  onOpenSettingsAction?: () => void;
  renderOverlays: () => ReactNode;
}

interface MobileNavItem {
  id: MobileTab;
  icon: ReactNode;
  label: string;
}

function AppMobileLayout({
  selectedSession,
  mobileViewerRef,
  mobileTab,
  onMobileTabChange,
  renderSessionViewer,
  renderSessionList,
  renderProjectList,
  appViewItems = [],
  renderAppView,
  renderDashboard,
  renderSettings,
  routeSessionPending = false,
  renderRouteSessionPending,
  showDashboardTab = true,
  settingsLabel,
  settingsIcon,
  settingsActionOnly = false,
  onOpenSettingsAction,
  renderOverlays,
}: AppMobileLayoutProps) {
  const { t } = useTranslation();
  const sheetRef = useRef<HTMLDialogElement>(null);
  const moreButtonRef = useRef<HTMLButtonElement>(null);
  const [moreOpen, setMoreOpen] = useState(false);

  const settingsItem: MobileNavItem = {
    id: "settings",
    icon: settingsIcon || (settingsActionOnly ? <Database className="h-5 w-5" /> : <Settings className="h-5 w-5" />),
    label: settingsLabel || t('settings.title', 'Settings'),
  };

  const primaryTabs = useMemo<MobileNavItem[]>(() => {
    const next: MobileNavItem[] = [
      { id: "list", icon: <List className="h-5 w-5" />, label: t('app.mobileNav.list', 'List') },
      { id: "projects", icon: <FolderOpen className="h-5 w-5" />, label: t('app.mobileNav.projects', 'Projects') },
    ];
    if (showDashboardTab) {
      next.push({ id: "dashboard", icon: <LayoutDashboard className="h-5 w-5" />, label: t('app.mobileNav.dashboard', 'Overview') });
    }
    return next;
  }, [showDashboardTab, t]);

  const sheetItems = useMemo<MobileNavItem[]>(() => appViewItems.map((item) => ({
    id: item.tabId,
    icon: <AppViewIcon icon={item.icon} className="h-5 w-5" />,
    label: item.label,
  })), [appViewItems]);

  // With plugin views there are too many entries for one row: keep the four
  // primary destinations fixed and move settings + plugin views into a sheet.
  const hasMore = sheetItems.length > 0;
  const moreActive = hasMore && (settingsItem.id === mobileTab || mobileTab.startsWith("app:"));
  const labelFor = (id: MobileTab) => id === "settings" ? settingsItem.label : sheetItems.find((item) => item.id === id)?.label;
  const activeSheetLabel = mobileTab === "settings" || mobileTab.startsWith("app:") ? labelFor(mobileTab) : undefined;

  // Native dialog owns Escape, focus trapping and returning focus on close.
  useEffect(() => {
    const dialog = sheetRef.current;
    if (!dialog) return;
    if (moreOpen && !dialog.open) dialog.showModal();
    if (!moreOpen && dialog.open) dialog.close();
  }, [moreOpen]);

  const closeSheet = () => setMoreOpen(false);

  const selectTab = (tab: MobileTab) => {
    triggerHaptic("light");
    if (tab === "settings" && settingsActionOnly) {
      onOpenSettingsAction?.();
    } else {
      onMobileTabChange(tab);
    }
    closeSheet();
  };

  const showSessionLayer = !!selectedSession || routeSessionPending;

  return (
    <div className="relative flex flex-col h-screen-safe bg-background text-foreground safe-area-top">
      <ConnectionBanner />

      {showSessionLayer && (
        <div
          ref={mobileViewerRef}
          className="absolute inset-0 z-30 flex flex-col bg-background motion-drill motion-drill-enter"
        >
          <div className="flex-1 overflow-hidden">
            {selectedSession
              ? renderSessionViewer()
              : renderRouteSessionPending?.()}
          </div>
        </div>
      )}

      <div
        className="flex-1 overflow-hidden flex flex-col"
        style={{ visibility: showSessionLayer ? "hidden" : "visible" }}
      >
        {mobileTab === "list" && renderSessionList()}
        {mobileTab === "projects" && renderProjectList()}
        {mobileTab.startsWith("app:") && renderAppView(mobileTab.slice(4))}
        {showDashboardTab && mobileTab === "dashboard" && renderDashboard()}
        {!settingsActionOnly && mobileTab === "settings" && renderSettings()}
      </div>

      {!showSessionLayer && (
        <nav
          aria-label={t('app.mobileNav.label', 'Navigation')}
          className="flex-shrink-0 grid grid-cols-4 border-t border-border/30 bg-background safe-area-bottom"
        >
          {primaryTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              aria-label={tab.label}
              aria-current={mobileTab === tab.id ? "page" : undefined}
              onClick={() => selectTab(tab.id)}
              className={`flex min-h-14 flex-col items-center justify-center gap-0.5 px-1 motion-color focus-ring ${
                mobileTab === tab.id
                  ? "text-foreground"
                  : "text-muted-foreground"
              }`}
            >
              {tab.icon}
              <span className={`w-full text-center text-[11px] leading-4 ${mobileTab === tab.id ? "font-medium" : ""}`}>
                {tab.label}
              </span>
              <span className={`h-0.5 w-5 rounded-full ${mobileTab === tab.id ? "bg-theme-accent" : "bg-transparent"}`} aria-hidden="true" />
            </button>
          ))}

          {hasMore ? (
            <button
              ref={moreButtonRef}
              type="button"
              aria-label={t('app.mobileNav.more', 'More')}
              aria-current={moreActive ? "page" : undefined}
              aria-expanded={moreOpen}
              aria-haspopup="dialog"
              onClick={() => {
                triggerHaptic("light");
                setMoreOpen(true);
              }}
              className={`flex min-h-14 flex-col items-center justify-center gap-0.5 px-1 motion-color focus-ring ${
                moreActive ? "text-foreground" : "text-muted-foreground"
              }`}
            >
              <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
              <span className={`w-full text-center text-[11px] leading-4 ${moreActive ? "font-medium" : ""}`}>
                {t('app.mobileNav.more', 'More')}
              </span>
              <span className={`h-0.5 w-5 rounded-full ${moreActive ? "bg-theme-accent" : "bg-transparent"}`} aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              aria-label={settingsItem.label}
              aria-current={!settingsActionOnly && mobileTab === "settings" ? "page" : undefined}
              onClick={() => selectTab("settings")}
              className={`flex min-h-14 flex-col items-center justify-center gap-0.5 px-1 motion-color focus-ring ${
                mobileTab === "settings" ? "text-foreground" : "text-muted-foreground"
              }`}
            >
              {settingsItem.icon}
              <span className={`w-full text-center text-[11px] leading-4 ${mobileTab === "settings" ? "font-medium" : ""}`}>
                {settingsItem.label}
              </span>
              <span className={`h-0.5 w-5 rounded-full ${mobileTab === "settings" ? "bg-theme-accent" : "bg-transparent"}`} aria-hidden="true" />
            </button>
          )}
        </nav>
      )}

      <dialog
        ref={sheetRef}
        aria-label={t('app.mobileNav.more', 'More')}
        onClose={() => setMoreOpen(false)}
        onClick={(event) => {
          if (event.target === sheetRef.current) closeSheet();
        }}
        className="m-0 h-[min(75dvh,32rem)] w-full max-w-none overflow-hidden border-0 bg-transparent p-0 text-foreground backdrop:bg-black/50 open:fixed open:inset-x-0 open:bottom-0 open:top-auto"
      >
        <div className="safe-area-bottom mx-auto flex h-full w-full max-w-lg flex-col overflow-hidden rounded-t-lg border border-b-0 border-border bg-card shadow-xl">
          <div className="flex shrink-0 items-center justify-between border-b border-border/70 px-4 py-2.5">
            <div className="min-w-0">
              <div className="text-sm font-medium">{t('app.mobileNav.more', 'More')}</div>
              {activeSheetLabel && (
                <div className="truncate text-xs text-muted-foreground">{activeSheetLabel}</div>
              )}
            </div>
            <button
              type="button"
              aria-label={t('common.close', 'Close')}
              onClick={closeSheet}
              className="focus-ring grid size-10 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 py-2">
            <button
              type="button"
              aria-current={mobileTab === "settings" ? "page" : undefined}
              onClick={() => selectTab("settings")}
              className={`flex min-h-12 w-full items-center gap-3 rounded-md px-3 text-left text-sm motion-color focus-ring ${
                mobileTab === "settings" ? "bg-theme-accent/10 text-foreground" : "hover:bg-muted/60"
              }`}
            >
              <span className="shrink-0 text-muted-foreground">{settingsItem.icon}</span>
              <span className="min-w-0 flex-1 truncate">{settingsItem.label}</span>
              {mobileTab === "settings" && <Check className="size-4 shrink-0 text-theme-accent" aria-hidden="true" />}
            </button>
            <div className="my-1.5 border-t border-border/60" aria-hidden="true" />
            {sheetItems.map((item) => {
              const active = mobileTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={active ? "page" : undefined}
                  onClick={() => selectTab(item.id)}
                  className={`flex min-h-12 w-full items-center gap-3 rounded-md px-3 text-left text-sm motion-color focus-ring ${
                    active ? "bg-theme-accent/10 text-foreground" : "hover:bg-muted/60"
                  }`}
                >
                  <span className="shrink-0 text-muted-foreground">{item.icon}</span>
                  <span className="min-w-0 flex-1 break-words">{item.label}</span>
                  {active && <Check className="size-4 shrink-0 text-theme-accent" aria-hidden="true" />}
                </button>
              );
            })}
          </div>
        </div>
      </dialog>

      {renderOverlays()}
    </div>
  );
}

export default AppMobileLayout;
