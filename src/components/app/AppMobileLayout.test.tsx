// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

const showModal = vi.fn(function (this: HTMLDialogElement) {
  this.setAttribute('open', '')
})
const close = vi.fn(function (this: HTMLDialogElement) {
  this.removeAttribute('open')
})

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, fallback?: string) => {
      const labels: Record<string, string> = {
        'app.mobileNav.list': 'Sessions',
        'app.mobileNav.projects': 'Projects',
        'app.mobileNav.dashboard': 'Overview',
        'app.mobileNav.more': 'More',
        'app.mobileNav.label': 'Navigation',
      }
      return labels[key] ?? fallback ?? key
    },
  }),
}))

vi.mock('@/components/ConnectionBanner', () => ({ default: () => null }))
vi.mock('@/utils/haptics', () => ({ triggerHaptic: vi.fn() }))

Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value: showModal })
Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value: close })

import AppMobileLayout from './AppMobileLayout'
import type { AppMobileLayoutProps } from './AppMobileLayout'

function renderLayout(overrides: Partial<AppMobileLayoutProps> = {}) {
  const onMobileTabChange = vi.fn()
  const onOpenSettingsAction = vi.fn()
  const props: AppMobileLayoutProps = {
    selectedSession: null,
    mobileViewerRef: { current: null },
    mobileTab: 'list',
    onMobileTabChange,
    renderSessionViewer: () => <div>session viewer</div>,
    renderSessionList: () => <div>session list</div>,
    renderProjectList: () => <div>project list</div>,
    appViewItems: [],
    renderAppView: (viewId) => <div>{viewId}</div>,
    renderDashboard: () => <div>dashboard</div>,
    renderSettings: () => <div>settings</div>,
    showDashboardTab: true,
    renderOverlays: () => null,
    ...overrides,
  }
  render(<AppMobileLayout {...props} />)
  return { onMobileTabChange, onOpenSettingsAction }
}

afterEach(() => {
  cleanup()
  showModal.mockClear()
  close.mockClear()
})

describe('AppMobileLayout bottom navigation', () => {
  it('keeps four direct destinations with readable labels when there are no plugin views', () => {
    renderLayout()

    const nav = screen.getByRole('navigation', { name: 'Navigation' })
    const buttons = within(nav).getAllByRole('button')
    expect(buttons.map((button) => button.getAttribute('aria-label'))).toEqual([
      'Sessions',
      'Projects',
      'Overview',
      'Settings',
    ])
    expect(nav.className).toContain('grid-cols-4')
    for (const button of buttons) {
      expect(button.className).toContain('min-h-14')
      expect(button.textContent).toMatch(/Sessions|Projects|Overview|Settings/)
    }
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('routes split settings action without opening a tab', () => {
    const onOpenSettingsAction = vi.fn()
    const { onMobileTabChange } = renderLayout({
      settingsActionOnly: true,
      settingsLabel: 'Connect',
      onOpenSettingsAction,
    })

    fireEvent.click(screen.getByRole('button', { name: 'Connect' }))
    expect(onOpenSettingsAction).toHaveBeenCalledTimes(1)
    expect(onMobileTabChange).not.toHaveBeenCalled()
  })

  it('moves settings and many plugin views into a scrollable sheet', () => {
    const { onMobileTabChange } = renderLayout({
      mobileTab: 'app:builtin.kanban-board.view',
      appViewItems: [
        { id: 'builtin.kanban-board.view', tabId: 'app:builtin.kanban-board.view', label: 'Kanban with a very long label' },
        { id: 'builtin.daily-view.view', tabId: 'app:builtin.daily-view.view', label: 'Daily View', icon: 'calendar-days' },
      ],
    })

    const nav = screen.getByRole('navigation', { name: 'Navigation' })
    expect(within(nav).getAllByRole('button')).toHaveLength(4)
    const moreButton = screen.getByRole('button', { name: 'More' })
    expect(moreButton.getAttribute('aria-expanded')).toBe('false')
    expect(moreButton.getAttribute('aria-current')).toBe('page')

    fireEvent.click(moreButton)
    expect(showModal).toHaveBeenCalledTimes(1)

    const sheet = screen.getByRole('dialog', { name: 'More' })
    for (const name of ['Settings', 'Kanban with a very long label', 'Daily View']) {
      expect(within(sheet).getByRole('button', { name }).className).toContain('min-h-12')
    }
    const kanbanButton = within(sheet).getByRole('button', { name: 'Kanban with a very long label' })
    expect(kanbanButton.getAttribute('aria-current')).toBe('page')

    fireEvent.click(within(sheet).getByRole('button', { name: 'Daily View' }))
    expect(onMobileTabChange).toHaveBeenCalledWith('app:builtin.daily-view.view')
    expect(close).toHaveBeenCalledTimes(1)
  })

  it('hides the bottom navigation while a session is open', () => {
    renderLayout({ selectedSession: { id: 'session' } as never })

    expect(screen.queryByRole('navigation', { name: 'Navigation' })).toBeNull()
    expect(screen.getByText('session viewer')).toBeTruthy()
  })
})
