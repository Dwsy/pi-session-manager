import { describe, expect, it } from 'vitest'

import { PsmPluginUiContributionCatalog } from '../uiContributionCatalog'

const render = () => null

describe('PsmPluginUiContributionCatalog', () => {
  it('publishes sorted snapshots and normalizes panel side metadata', () => {
    const catalog = new PsmPluginUiContributionCatalog()

    catalog.registerAppView('plugin.z', { id: 'view.z', title: 'Z', render })
    catalog.registerAppView('plugin.a', { id: 'view.a', title: 'A', render })
    catalog.registerSessionPanel('plugin.z', { id: 'panel.z', title: 'Z', render })
    catalog.registerSessionPanel('plugin.a', {
      id: 'panel.a',
      title: 'A',
      side: 'bottom',
      render,
    })

    expect(catalog.snapshot()).toMatchObject({
      ready: true,
      appViews: [
        { id: 'view.a', pluginId: 'plugin.a' },
        { id: 'view.z', pluginId: 'plugin.z' },
      ],
      panels: [
        { id: 'panel.a', pluginId: 'plugin.a', side: 'bottom' },
        { id: 'panel.z', pluginId: 'plugin.z', side: 'right' },
      ],
    })
  })

  it('orders session list columns by declared order and falls back to a default order', () => {
    const catalog = new PsmPluginUiContributionCatalog()

    catalog.registerSessionListColumn('plugin.a', { id: 'column.default', title: 'Default', render })
    catalog.registerSessionListColumn('plugin.b', { id: 'column.last', title: 'Last', order: 500, render })
    catalog.registerSessionListColumn('plugin.c', { id: 'column.first', title: 'First', order: 10, render })

    expect(catalog.listSessionListColumns()).toMatchObject([
      { id: 'column.first', order: 10 },
      { id: 'column.default', order: 100 },
      { id: 'column.last', order: 500 },
    ])
    expect(
      catalog.registerSessionListColumn('plugin.d', { id: 'column.first', title: 'Duplicate', render }),
    ).toEqual({
      registered: false,
      duplicateMessage: 'Session list column already registered: column.first',
    })
  })

  it('orders project identity providers by priority with an id tie-breaker', () => {
    const catalog = new PsmPluginUiContributionCatalog()

    catalog.registerProjectIdentityProvider('plugin.b', {
      id: 'identity.b',
      resolve: () => null,
    })
    catalog.registerProjectIdentityProvider('plugin.c', {
      id: 'identity.c',
      priority: 5,
      resolve: () => null,
    })
    catalog.registerProjectIdentityProvider('plugin.a', {
      id: 'identity.a',
      priority: 5,
      resolve: () => null,
    })

    expect(catalog.listProjectIdentityProviders()).toMatchObject([
      { id: 'identity.a', priority: 5, pluginId: 'plugin.a' },
      { id: 'identity.c', priority: 5, pluginId: 'plugin.c' },
      { id: 'identity.b', priority: 100, pluginId: 'plugin.b' },
    ])
    expect(catalog.snapshot().projectIdentityProviders).toHaveLength(3)
  })

  it('rejects duplicate project identity providers and removes them with their plugin', () => {
    const catalog = new PsmPluginUiContributionCatalog()
    const resolve = () => null

    expect(
      catalog.registerProjectIdentityProvider('plugin.a', { id: 'identity.shared', resolve }),
    ).toEqual({ registered: true })
    expect(
      catalog.registerProjectIdentityProvider('plugin.b', { id: 'identity.shared', resolve }),
    ).toEqual({
      registered: false,
      duplicateMessage: 'Project identity provider already registered: identity.shared',
    })
    expect(catalog.listProjectIdentityProviders()).toEqual([
      expect.objectContaining({ id: 'identity.shared', pluginId: 'plugin.a' }),
    ])

    catalog.removePlugin('plugin.a')

    expect(catalog.listProjectIdentityProviders()).toEqual([])
  })

  it('preserves warning and silent duplicate registration semantics', () => {
    const catalog = new PsmPluginUiContributionCatalog()

    expect(
      catalog.registerAppView('plugin.first', {
        id: 'view.shared',
        title: 'First',
        render,
      }),
    ).toEqual({ registered: true })
    expect(
      catalog.registerAppView('plugin.second', {
        id: 'view.shared',
        title: 'Second',
        render,
      }),
    ).toEqual({
      registered: false,
      duplicateMessage: 'App view already registered: view.shared',
    })

    expect(
      catalog.registerSessionListAction('plugin.first', {
        id: 'action.shared',
        title: 'First',
        run: () => undefined,
      }),
    ).toEqual({ registered: true })
    expect(
      catalog.registerSessionListAction('plugin.second', {
        id: 'action.shared',
        title: 'Second',
        run: () => undefined,
      }),
    ).toEqual({ registered: false })
  })

  it('allows only one plugin to take over a named host toolbar slot', () => {
    const catalog = new PsmPluginUiContributionCatalog()

    expect(
      catalog.registerSessionToolbarItem('plugin.first', {
        id: 'toolbar.first',
        title: 'First',
        hostSlot: 'system-prompt-tools',
        render,
      }),
    ).toEqual({ registered: true })

    expect(
      catalog.registerSessionToolbarItem('plugin.second', {
        id: 'toolbar.second',
        title: 'Second',
        hostSlot: 'system-prompt-tools',
        render,
      }),
    ).toEqual({
      registered: false,
      duplicateMessage: 'Session toolbar host slot already registered: system-prompt-tools (toolbar.first)',
    })
  })

  it('removes every contribution owned by one plugin without touching another', () => {
    const catalog = new PsmPluginUiContributionCatalog()
    const failedPlugin = 'plugin.failed'

    catalog.registerAppView(failedPlugin, { id: 'failed.app', title: 'App', render })
    catalog.registerAppSidebarView(failedPlugin, {
      id: 'failed.sidebar',
      title: 'Sidebar',
      appViewId: 'failed.app',
      render,
    })
    catalog.registerProjectSessionView(failedPlugin, {
      id: 'failed.project-session',
      title: 'Project Sessions',
      modes: [{ id: 'day', title: 'Day' }],
      render,
    })
    catalog.registerSessionListAction(failedPlugin, {
      id: 'failed.session-list',
      title: 'Session List',
      run: () => undefined,
    })
    catalog.registerSessionListColumn(failedPlugin, {
      id: 'failed.session-column',
      title: 'Session Column',
      render,
    })
    catalog.registerProjectListAction(failedPlugin, {
      id: 'failed.project-list',
      title: 'Project List',
      run: () => undefined,
    })
    catalog.registerSessionContextMenuAction(failedPlugin, {
      id: 'failed.context-menu',
      title: 'Context Menu',
      run: () => undefined,
    })
    catalog.registerSessionToolbarItem(failedPlugin, {
      id: 'failed.toolbar',
      title: 'Toolbar',
      render,
    })
    catalog.registerSessionPanel(failedPlugin, {
      id: 'failed.panel',
      title: 'Panel',
      render,
    })
    catalog.registerSessionTreeView(failedPlugin, {
      id: 'failed.tree',
      title: 'Tree',
      render,
    })
    catalog.registerSessionMainView(failedPlugin, {
      id: 'failed.main',
      title: 'Main',
      render,
    })
    catalog.registerSelectionAction(failedPlugin, {
      id: 'failed.selection-action',
      title: 'Selection Action',
      run: () => undefined,
    })
    catalog.registerSessionHighlightProvider(failedPlugin, {
      id: 'failed.highlight-provider',
      resolveHighlights: () => [],
    })
    catalog.registerAppView('plugin.healthy', {
      id: 'healthy.app',
      title: 'Healthy',
      render,
    })

    expect(catalog.idsForPlugin(failedPlugin)).toEqual({
      appViews: ['failed.app'],
      appSidebarViews: ['failed.sidebar'],
    })

    catalog.removePlugin(failedPlugin)

    expect(catalog.snapshot()).toEqual({
      ready: true,
      appViews: [expect.objectContaining({ id: 'healthy.app', pluginId: 'plugin.healthy' })],
      appSidebarViews: [],
      projectSessionViews: [],
      sessionListActions: [],
      sessionListColumns: [],
      projectListActions: [],
      projectIdentityProviders: [],
      sessionContextMenuActions: [],
      toolbarItems: [],
      panels: [],
      treeViews: [],
      mainViews: [],
      selectionActions: [],
      highlightProviders: [],
    })

    catalog.clear()
    expect(catalog.snapshot(false)).toEqual({
      ready: false,
      appViews: [],
      appSidebarViews: [],
      projectSessionViews: [],
      sessionListActions: [],
      sessionListColumns: [],
      projectListActions: [],
      projectIdentityProviders: [],
      sessionContextMenuActions: [],
      toolbarItems: [],
      panels: [],
      treeViews: [],
      mainViews: [],
      selectionActions: [],
      highlightProviders: [],
    })
  })
})

describe('PsmPluginUiContributionCatalog localization', () => {
  it('resolves lazy titles on every read so plugin labels follow the app language', () => {
    const catalog = new PsmPluginUiContributionCatalog()
    let language = 'en'
    const label = (en: string, zh: string) => () => (language === 'en' ? en : zh)

    catalog.registerSelectionAction('plugin.a', {
      id: 'act.a',
      title: label('Bookmark', '收藏书签'),
      run: () => {},
    })
    catalog.registerAppView('plugin.a', {
      id: 'view.a',
      title: label('Bookmarks', '书签'),
      render,
    })
    catalog.registerProjectSessionView('plugin.a', {
      id: 'psv.a',
      title: label('Grouping', '分组'),
      modes: [{ id: 'day', title: label('Day', '日') }],
      render,
    })

    expect(catalog.listSelectionActions()[0]?.title).toBe('Bookmark')
    expect(catalog.listAppViews()[0]?.title).toBe('Bookmarks')
    expect(catalog.listProjectSessionViews()[0]?.modes[0]?.title).toBe('Day')

    language = 'zh'

    expect(catalog.listSelectionActions()[0]?.title).toBe('收藏书签')
    expect(catalog.listAppViews()[0]?.title).toBe('书签')
    expect(catalog.listProjectSessionViews()[0]?.modes[0]?.title).toBe('日')
  })
})
