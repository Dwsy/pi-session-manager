import type {
  PsmAppSidebarViewRegistration,
  PsmAppViewRegistration,
  PsmProjectIdentityProviderRegistration,
  PsmLocalizableText,
  PsmProjectListActionRegistration,
  PsmProjectSessionViewMode,
  PsmProjectSessionViewRegistration,
  PsmSessionContextMenuActionRegistration,
  PsmSessionListActionRegistration,
  PsmSessionListColumnRegistration,
  PsmSessionMainViewRegistration,
  PsmSessionPanelRegistration,
  PsmSelectionActionRegistration,
  PsmSessionHighlightProviderRegistration,
  PsmSessionToolbarItemRegistration,
  PsmSessionTreeViewRegistration,
} from '@dwsy/plugin-sdk'

import type {
  PsmAppSidebarViewRuntimeRegistration,
  PsmAppViewRuntimeRegistration,
  PsmPluginSessionUiSnapshot,
  PsmProjectIdentityProviderRuntimeRegistration,
  PsmProjectListActionRuntimeRegistration,
  PsmProjectSessionViewRuntimeRegistration,
  PsmSessionContextMenuActionRuntimeRegistration,
  PsmSessionListActionRuntimeRegistration,
  PsmSessionListColumnRuntimeRegistration,
  PsmSessionMainViewRuntimeRegistration,
  PsmSessionPanelRuntimeRegistration,
  PsmSelectionActionRuntimeRegistration,
  PsmSessionHighlightProviderRuntimeRegistration,
  PsmSessionToolbarItemRuntimeRegistration,
  PsmSessionTreeViewRuntimeRegistration,
} from './types'

const DEFAULT_COLUMN_ORDER = 100
const DEFAULT_PROJECT_IDENTITY_PRIORITY = 100
const DEFAULT_SELECTION_ACTION_ORDER = 100

export interface PsmUiContributionRegistrationResult {
  registered: boolean
  duplicateMessage?: string
}

export interface PsmPluginUiContributionIds {
  appViews: string[]
  appSidebarViews: string[]
}

/**
 * A contribution as the plugin registered it: the title may still be a lazy
 * resolver. The host resolves it every time it rebuilds a snapshot, so plugin
 * labels follow the app language instead of freezing at activation time.
 */
type Raw<T extends { title: PsmLocalizableText }> = Omit<T, 'title'> & {
  title: PsmLocalizableText
}

type RawProjectSessionView = Omit<
  PsmProjectSessionViewRuntimeRegistration,
  'title' | 'modes'
> & {
  title: PsmLocalizableText
  modes: PsmProjectSessionViewMode[]
}

export function resolveLocalizableText(value: PsmLocalizableText): string {
  return typeof value === 'function' ? value() : value
}

function resolveTitle<T extends { title: PsmLocalizableText }>(entry: T): T & { title: string } {
  return { ...entry, title: resolveLocalizableText(entry.title) }
}

function sortedValues<T extends { id: string }>(entries: Map<string, T>): T[] {
  return Array.from(entries.values()).sort((a, b) => a.id.localeCompare(b.id))
}

function removeOwned<T extends { pluginId: string }>(entries: Map<string, T>, pluginId: string) {
  for (const [id, entry] of entries) {
    if (entry.pluginId === pluginId) entries.delete(id)
  }
}

function ownedIds<T extends { id: string; pluginId: string }>(entries: Map<string, T>, pluginId: string) {
  return sortedValues(entries)
    .filter((entry) => entry.pluginId === pluginId)
    .map((entry) => entry.id)
}

export class PsmPluginUiContributionCatalog {
  private readonly appViews = new Map<string, Raw<PsmAppViewRuntimeRegistration>>()
  private readonly appSidebarViews = new Map<string, Raw<PsmAppSidebarViewRuntimeRegistration>>()
  private readonly projectSessionViews = new Map<string, RawProjectSessionView>()
  private readonly sessionListActions = new Map<string, Raw<PsmSessionListActionRuntimeRegistration>>()
  private readonly sessionListColumns = new Map<string, Raw<PsmSessionListColumnRuntimeRegistration>>()
  private readonly projectListActions = new Map<string, Raw<PsmProjectListActionRuntimeRegistration>>()
  private readonly projectIdentityProviders = new Map<
    string,
    PsmProjectIdentityProviderRuntimeRegistration
  >()
  private readonly sessionContextMenuActions = new Map<string, Raw<PsmSessionContextMenuActionRuntimeRegistration>>()
  private readonly sessionToolbarItems = new Map<string, Raw<PsmSessionToolbarItemRuntimeRegistration>>()
  private readonly sessionPanels = new Map<string, Raw<PsmSessionPanelRuntimeRegistration>>()
  private readonly sessionTreeViews = new Map<string, Raw<PsmSessionTreeViewRuntimeRegistration>>()
  private readonly sessionMainViews = new Map<string, Raw<PsmSessionMainViewRuntimeRegistration>>()
  private readonly selectionActions = new Map<string, Raw<PsmSelectionActionRuntimeRegistration>>()
  private readonly highlightProviders = new Map<string, PsmSessionHighlightProviderRuntimeRegistration>()

  registerAppView(pluginId: string, view: PsmAppViewRegistration): PsmUiContributionRegistrationResult {
    if (this.appViews.has(view.id)) {
      return { registered: false, duplicateMessage: `App view already registered: ${view.id}` }
    }
    this.appViews.set(view.id, { ...view, pluginId })
    return { registered: true }
  }

  registerAppSidebarView(
    pluginId: string,
    view: PsmAppSidebarViewRegistration,
  ): PsmUiContributionRegistrationResult {
    if (this.appSidebarViews.has(view.id)) {
      return { registered: false, duplicateMessage: `App sidebar view already registered: ${view.id}` }
    }
    this.appSidebarViews.set(view.id, { ...view, pluginId })
    return { registered: true }
  }

  registerProjectSessionView(
    pluginId: string,
    view: PsmProjectSessionViewRegistration,
  ): PsmUiContributionRegistrationResult {
    if (this.projectSessionViews.has(view.id)) {
      return { registered: false, duplicateMessage: `Project session view already registered: ${view.id}` }
    }
    this.projectSessionViews.set(view.id, { ...view, pluginId })
    return { registered: true }
  }

  registerSessionListAction(
    pluginId: string,
    action: PsmSessionListActionRegistration,
  ): PsmUiContributionRegistrationResult {
    if (this.sessionListActions.has(action.id)) return { registered: false }
    this.sessionListActions.set(action.id, { ...action, pluginId })
    return { registered: true }
  }

  registerSessionListColumn(
    pluginId: string,
    column: PsmSessionListColumnRegistration,
  ): PsmUiContributionRegistrationResult {
    if (this.sessionListColumns.has(column.id)) {
      return { registered: false, duplicateMessage: `Session list column already registered: ${column.id}` }
    }
    this.sessionListColumns.set(column.id, { ...column, pluginId, order: column.order ?? DEFAULT_COLUMN_ORDER })
    return { registered: true }
  }

  registerProjectListAction(
    pluginId: string,
    action: PsmProjectListActionRegistration,
  ): PsmUiContributionRegistrationResult {
    if (this.projectListActions.has(action.id)) return { registered: false }
    this.projectListActions.set(action.id, { ...action, pluginId })
    return { registered: true }
  }

  registerProjectIdentityProvider(
    pluginId: string,
    provider: PsmProjectIdentityProviderRegistration,
  ): PsmUiContributionRegistrationResult {
    if (this.projectIdentityProviders.has(provider.id)) {
      return {
        registered: false,
        duplicateMessage: `Project identity provider already registered: ${provider.id}`,
      }
    }
    this.projectIdentityProviders.set(provider.id, {
      ...provider,
      pluginId,
      priority: provider.priority ?? DEFAULT_PROJECT_IDENTITY_PRIORITY,
    })
    return { registered: true }
  }

  registerSessionContextMenuAction(
    pluginId: string,
    action: PsmSessionContextMenuActionRegistration,
  ): PsmUiContributionRegistrationResult {
    if (this.sessionContextMenuActions.has(action.id)) return { registered: false }
    this.sessionContextMenuActions.set(action.id, { ...action, pluginId })
    return { registered: true }
  }

  registerSessionToolbarItem(
    pluginId: string,
    item: PsmSessionToolbarItemRegistration,
  ): PsmUiContributionRegistrationResult {
    if (this.sessionToolbarItems.has(item.id)) {
      return { registered: false, duplicateMessage: `Session toolbar item already registered: ${item.id}` }
    }
    if (item.hostSlot) {
      const occupied = Array.from(this.sessionToolbarItems.values()).find((entry) => entry.hostSlot === item.hostSlot)
      if (occupied) {
        return {
          registered: false,
          duplicateMessage: `Session toolbar host slot already registered: ${item.hostSlot} (${occupied.id})`,
        }
      }
    }
    this.sessionToolbarItems.set(item.id, { ...item, pluginId })
    return { registered: true }
  }

  registerSessionPanel(
    pluginId: string,
    panel: PsmSessionPanelRegistration,
  ): PsmUiContributionRegistrationResult {
    if (this.sessionPanels.has(panel.id)) {
      return { registered: false, duplicateMessage: `Session panel already registered: ${panel.id}` }
    }
    this.sessionPanels.set(panel.id, { ...panel, pluginId, side: panel.side ?? 'right' })
    return { registered: true }
  }

  registerSessionTreeView(
    pluginId: string,
    view: PsmSessionTreeViewRegistration,
  ): PsmUiContributionRegistrationResult {
    if (this.sessionTreeViews.has(view.id)) {
      return { registered: false, duplicateMessage: `Session tree view already registered: ${view.id}` }
    }
    this.sessionTreeViews.set(view.id, { ...view, pluginId })
    return { registered: true }
  }

  registerSessionMainView(
    pluginId: string,
    view: PsmSessionMainViewRegistration,
  ): PsmUiContributionRegistrationResult {
    if (this.sessionMainViews.has(view.id)) {
      return { registered: false, duplicateMessage: `Session main view already registered: ${view.id}` }
    }
    this.sessionMainViews.set(view.id, { ...view, pluginId })
    return { registered: true }
  }

  registerSelectionAction(
    pluginId: string,
    action: PsmSelectionActionRegistration,
  ): PsmUiContributionRegistrationResult {
    if (this.selectionActions.has(action.id)) {
      return { registered: false, duplicateMessage: `Selection action already registered: ${action.id}` }
    }
    this.selectionActions.set(action.id, {
      ...action,
      pluginId,
      order: action.order ?? DEFAULT_SELECTION_ACTION_ORDER,
    })
    return { registered: true }
  }

  registerSessionHighlightProvider(
    pluginId: string,
    provider: PsmSessionHighlightProviderRegistration,
  ): PsmUiContributionRegistrationResult {
    if (this.highlightProviders.has(provider.id)) {
      return { registered: false, duplicateMessage: `Session highlight provider already registered: ${provider.id}` }
    }
    this.highlightProviders.set(provider.id, { ...provider, pluginId })
    return { registered: true }
  }

  listAppViews(): PsmAppViewRuntimeRegistration[] {
    return sortedValues(this.appViews).map(resolveTitle)
  }

  listAppSidebarViews(): PsmAppSidebarViewRuntimeRegistration[] {
    return sortedValues(this.appSidebarViews).map(resolveTitle)
  }

  listProjectSessionViews(): PsmProjectSessionViewRuntimeRegistration[] {
    return sortedValues(this.projectSessionViews).map((view) => ({
      ...resolveTitle(view),
      modes: view.modes.map((mode) => ({ ...mode, title: resolveLocalizableText(mode.title) })),
    }))
  }

  listSessionListActions(): PsmSessionListActionRuntimeRegistration[] {
    return sortedValues(this.sessionListActions).map(resolveTitle)
  }

  listSessionListColumns(): PsmSessionListColumnRuntimeRegistration[] {
    return sortedValues(this.sessionListColumns).map(resolveTitle).sort(
      (a, b) => (a.order ?? DEFAULT_COLUMN_ORDER) - (b.order ?? DEFAULT_COLUMN_ORDER),
    )
  }

  listProjectListActions(): PsmProjectListActionRuntimeRegistration[] {
    return sortedValues(this.projectListActions).map(resolveTitle)
  }

  listProjectIdentityProviders(): PsmProjectIdentityProviderRuntimeRegistration[] {
    return sortedValues(this.projectIdentityProviders).sort(
      (a, b) => a.priority - b.priority || a.id.localeCompare(b.id),
    )
  }

  listSessionContextMenuActions(): PsmSessionContextMenuActionRuntimeRegistration[] {
    return sortedValues(this.sessionContextMenuActions).map(resolveTitle)
  }

  listSessionToolbarItems(): PsmSessionToolbarItemRuntimeRegistration[] {
    return sortedValues(this.sessionToolbarItems).map(resolveTitle)
  }

  listSessionPanels(): PsmSessionPanelRuntimeRegistration[] {
    return sortedValues(this.sessionPanels).map(resolveTitle)
  }

  listSessionTreeViews(): PsmSessionTreeViewRuntimeRegistration[] {
    return sortedValues(this.sessionTreeViews).map(resolveTitle)
  }

  listSessionMainViews(): PsmSessionMainViewRuntimeRegistration[] {
    return sortedValues(this.sessionMainViews).map(resolveTitle)
  }

  listSelectionActions(): PsmSelectionActionRuntimeRegistration[] {
    return sortedValues(this.selectionActions).map(resolveTitle).sort(
      (a, b) => a.order - b.order || a.id.localeCompare(b.id),
    )
  }

  listSessionHighlightProviders(): PsmSessionHighlightProviderRuntimeRegistration[] {
    return sortedValues(this.highlightProviders)
  }

  snapshot(ready = true): PsmPluginSessionUiSnapshot {
    return {
      ready,
      appViews: this.listAppViews(),
      appSidebarViews: this.listAppSidebarViews(),
      projectSessionViews: this.listProjectSessionViews(),
      sessionListActions: this.listSessionListActions(),
      sessionListColumns: this.listSessionListColumns(),
      projectListActions: this.listProjectListActions(),
      projectIdentityProviders: this.listProjectIdentityProviders(),
      sessionContextMenuActions: this.listSessionContextMenuActions(),
      toolbarItems: this.listSessionToolbarItems(),
      panels: this.listSessionPanels(),
      treeViews: this.listSessionTreeViews(),
      mainViews: this.listSessionMainViews(),
      selectionActions: this.listSelectionActions(),
      highlightProviders: this.listSessionHighlightProviders(),
    }
  }

  idsForPlugin(pluginId: string): PsmPluginUiContributionIds {
    return {
      appViews: ownedIds(this.appViews, pluginId),
      appSidebarViews: ownedIds(this.appSidebarViews, pluginId),
    }
  }

  removePlugin(pluginId: string) {
    removeOwned(this.appViews, pluginId)
    removeOwned(this.appSidebarViews, pluginId)
    removeOwned(this.projectSessionViews, pluginId)
    removeOwned(this.sessionListActions, pluginId)
    removeOwned(this.sessionListColumns, pluginId)
    removeOwned(this.projectListActions, pluginId)
    removeOwned(this.projectIdentityProviders, pluginId)
    removeOwned(this.sessionContextMenuActions, pluginId)
    removeOwned(this.sessionToolbarItems, pluginId)
    removeOwned(this.sessionPanels, pluginId)
    removeOwned(this.sessionTreeViews, pluginId)
    removeOwned(this.sessionMainViews, pluginId)
    removeOwned(this.selectionActions, pluginId)
    removeOwned(this.highlightProviders, pluginId)
  }

  clear() {
    this.appViews.clear()
    this.appSidebarViews.clear()
    this.projectSessionViews.clear()
    this.sessionListActions.clear()
    this.sessionListColumns.clear()
    this.projectListActions.clear()
    this.projectIdentityProviders.clear()
    this.sessionContextMenuActions.clear()
    this.sessionToolbarItems.clear()
    this.sessionPanels.clear()
    this.sessionTreeViews.clear()
    this.sessionMainViews.clear()
    this.selectionActions.clear()
    this.highlightProviders.clear()
  }
}
