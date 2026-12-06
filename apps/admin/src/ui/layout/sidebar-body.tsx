import { useQuery } from '@tanstack/react-query'
import {
  AlertTriangle,
  ExternalLink,
  PanelLeftClose,
  Search,
} from 'lucide-react'
import type { MouseEvent as ReactMouseEvent } from 'react'
import { useEffect, useMemo, useRef } from 'react'
import { NavLink, useLocation } from 'react-router'
import type { SidebarNode, SidebarSection } from 'virtual:admin-routes'
import { shellRoutes, sidebarTree } from 'virtual:admin-routes'

import { getAppInfo } from '~/api/system'
import { API_URL, GATEWAY_URL } from '~/constants/env'
import { APP_SHELL_HEADER_HEIGHT_CLASS } from '~/constants/layout'
import { useI18n } from '~/i18n'
import { useOpenCommandPalette } from '~/ui/command-palette'
import { SidebarAccountMenu } from '~/ui/layout/sidebar-account-menu'
import { useSidebarExpandStore } from '~/ui/layout/sidebar-expand-store'
import {
  collectActiveParentPaths,
  doesRouteMatch,
  filterSidebarNode,
  SidebarNavItem,
} from '~/ui/layout/sidebar-nav-item'
import { showContextMenu } from '~/ui/overlay/context-menu'
import { Scroll } from '~/ui/primitives/scroll'
import { cn } from '~/utils/cn'

import faviconUrl from '../../../favicon.png'

export function SidebarBody(props: { onCollapseSidebar?: () => void }) {
  const location = useLocation()
  const { t } = useI18n()
  const appInfoQuery = useQuery({
    queryFn: getAppInfo,
    queryKey: ['shell', 'app-info'],
    retry: false,
  })
  const activeRoute =
    [...shellRoutes]
      .sort((a, b) => b.path.length - a.path.length)
      .find((route) => location.pathname.startsWith(route.path)) ??
    shellRoutes[0]
  const shouldShowDebugMenu =
    window.injectData.PAGE_PROXY || appInfoQuery.data?.version === 'dev'
  const isInApiDebugMode = Boolean(
    localStorage.getItem('__api') ||
    localStorage.getItem('__gateway') ||
    sessionStorage.getItem('__api') ||
    sessionStorage.getItem('__gateway') ||
    window.injectData.PAGE_PROXY,
  )
  const visibleSidebarNavigation: SidebarSection[] = useMemo(
    () =>
      shouldShowDebugMenu
        ? sidebarTree
        : sidebarTree
            .map((section) => ({
              ...section,
              items: section.items.flatMap((node) => {
                const visibleNode = filterSidebarNode(node)

                return visibleNode ? [visibleNode] : []
              }),
            }))
            .filter((section) => section.items.length > 0),
    [shouldShowDebugMenu],
  )
  const isRouteActive = (route: SidebarNode['route']) =>
    doesRouteMatch(route, activeRoute.path, location.pathname)
  const isNodeActive = (node: SidebarNode): boolean =>
    isRouteActive(node.route) ||
    (node.children ?? []).some((child) => isNodeActive(child))
  const expandedPaths = useSidebarExpandStore((s) => s.expanded)
  const ensureExpanded = useSidebarExpandStore((s) => s.ensureExpanded)
  const toggleExpandedPath = useSidebarExpandStore((s) => s.toggle)
  const openCommandPalette = useOpenCommandPalette()
  const navRef = useRef<HTMLElement>(null)

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      navRef.current
        ?.querySelector('[aria-current="page"]')
        ?.scrollIntoView({ block: 'nearest' })
    })
    return () => cancelAnimationFrame(frame)
  }, [location.pathname])

  useEffect(() => {
    const activeNodePaths = visibleSidebarNavigation
      .flatMap((section) => section.items)
      .flatMap((node) =>
        collectActiveParentPaths(node, activeRoute.path, location.pathname),
      )

    if (!activeNodePaths.length) return
    ensureExpanded(activeNodePaths)
  }, [
    activeRoute.path,
    ensureExpanded,
    location.pathname,
    visibleSidebarNavigation,
  ])
  const handleBrandContextMenu = (event: ReactMouseEvent) => {
    event.preventDefault()
    const version = appInfoQuery.data?.version ?? window.version ?? '—'
    showContextMenu([
      {
        disabled: true,
        key: 'version',
        label: `Version ${version}`,
      },
      { key: 'sep', type: 'divider' },
      {
        icon: ExternalLink,
        key: 'github',
        label: 'GitHub',
        onClick: () => {
          window.open(
            'https://github.com/mx-space',
            '_blank',
            'noopener,noreferrer',
          )
        },
      },
    ])
  }

  return (
    <>
      <div
        className={cn(
          'flex shrink-0 items-center justify-between gap-2 pl-3 pr-3',
          APP_SHELL_HEADER_HEIGHT_CLASS,
        )}
      >
        <div
          className="flex min-w-0 items-center gap-2 px-1 py-1"
          onContextMenu={handleBrandContextMenu}
        >
          <img
            alt=""
            className="size-5 shrink-0"
            decoding="async"
            src={faviconUrl}
          />
          <span className="truncate text-sm font-semibold tracking-tight text-fg">
            Mix Space
          </span>
        </div>
        {props.onCollapseSidebar ? (
          <button
            aria-label={t('ui.layout.collapseSidebar')}
            className="outline-hidden hidden size-7 shrink-0 items-center justify-center rounded-xs text-fg-subtle transition-colors hover:bg-black/[0.04] hover:text-fg focus-visible:ring-[3px] focus-visible:ring-accent/15 lg:inline-flex dark:hover:bg-white/[0.06]"
            onClick={props.onCollapseSidebar}
            title={t('ui.layout.collapseSidebar')}
            type="button"
          >
            <PanelLeftClose aria-hidden="true" className="size-3.5" />
          </button>
        ) : null}
      </div>

      <div className="shrink-0 px-2 pb-1">
        <button
          className="flex h-8 w-full items-center gap-2 rounded-sm bg-surface-inset pl-2.5 pr-1.5 text-sm text-fg-subtle transition-colors hover:text-fg-muted dark:bg-white/[0.04]"
          onClick={openCommandPalette}
          type="button"
        >
          <Search aria-hidden="true" className="size-3.5 shrink-0" />
          <span className="min-w-0 flex-1 truncate text-left">
            {t('commandPalette.hint')}
          </span>
          <kbd className="shrink-0 rounded-[4px] bg-surface-card px-1.5 font-sans text-xs leading-4 text-fg-subtle ring-1 ring-border-strong dark:bg-transparent">
            ⌘K
          </kbd>
        </button>
      </div>

      <nav
        className="min-h-0 flex-1"
        aria-label={t('common.primaryNavigation')}
        ref={navRef}
      >
        <Scroll className="h-full" innerClassName="flex flex-col pb-4 pt-1">
          {visibleSidebarNavigation.map((section, sectionIndex) => (
            <div
              className="grid gap-px px-2"
              key={section.titleKey ?? `section-${sectionIndex}`}
            >
              {section.titleKey ? (
                <div className="flex h-7 items-end px-2.5 pb-1 text-xs font-medium tracking-[0.08em] text-fg-subtle">
                  {t(section.titleKey)}
                </div>
              ) : null}
              {section.items.map((node) => (
                <SidebarNavItem
                  active={isNodeActive(node)}
                  depth={0}
                  isExpanded={(path) => expandedPaths.has(path)}
                  isRouteActive={isRouteActive}
                  isNodeActive={isNodeActive}
                  key={node.route.path}
                  node={node}
                  onExpandedChange={toggleExpandedPath}
                  t={t}
                />
              ))}
            </div>
          ))}
        </Scroll>
      </nav>

      {isInApiDebugMode ? (
        <NavLink
          className={cn(
            'flex items-center gap-1.5 border-t px-3 py-1.5 text-xs transition-colors',
            window.injectData.PAGE_PROXY
              ? 'border-danger/30 bg-danger-soft text-danger hover:bg-danger/15'
              : 'border-warning/30 bg-warning-soft text-warning hover:bg-warning/15',
          )}
          title={`Endpoint: ${API_URL || '-'}\nGateway: ${GATEWAY_URL || '-'}${
            window.injectData.PAGE_PROXY ? '\nLocal dev mode' : ''
          }`}
          to="/setup-api"
        >
          <AlertTriangle aria-hidden="true" className="size-3.5 shrink-0" />
          <span className="min-w-0 flex-1 truncate font-medium">
            {window.injectData.PAGE_PROXY ? 'Local dev mode' : 'API debug mode'}
          </span>
        </NavLink>
      ) : null}

      <div className="shrink-0 border-t border-border p-2">
        <SidebarAccountMenu />
      </div>
    </>
  )
}
