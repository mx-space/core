import { useMemo } from 'react'
import { useInRouterContext, useLocation } from 'react-router'

import { useI18n } from '~/i18n'

import { findBestRouteMatch } from './use-document-title'

function useRouteMetaAt(pathname: string) {
  const { t } = useI18n()
  return useMemo(() => {
    const route = findBestRouteMatch(pathname)
    return {
      description: route?.descriptionKey ? t(route.descriptionKey) : undefined,
      icon: route?.icon,
      title: route?.titleKey ? t(route.titleKey) : undefined,
    }
  }, [pathname, t])
}

function RouterlessMeta() {
  return useRouteMetaAt('')
}

function RoutedMeta() {
  return useRouteMetaAt(useLocation().pathname)
}

export function useRouteMeta() {
  return useInRouterContext() ? RoutedMeta() : RouterlessMeta()
}
