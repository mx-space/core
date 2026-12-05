import { Folder, Inbox } from 'lucide-react'

import { APP_SHELL_HEADER_HEIGHT_CLASS } from '~/constants/layout'
import { useI18n } from '~/i18n'
import type { ProjectModel } from '~/models/project'
import { MobileHeaderAffordance } from '~/ui/layout/mobile-header-affordance'
import { EmptyState } from '~/ui/patterns/EmptyState'
import { Button } from '~/ui/primitives/button'
import { cn } from '~/utils/cn'

import type { ProjectAvatarSize } from '../types/projects'
import { readInitial } from '../utils/projects'

export function ProjectAvatar(props: {
  project: Pick<ProjectModel, 'avatar' | 'name'>
  size?: ProjectAvatarSize
}) {
  const sizeClass =
    props.size === 'large'
      ? 'size-14 text-xl'
      : props.size === 'small'
        ? 'size-6 text-xs'
        : 'size-10 text-sm'

  if (props.project.avatar) {
    return (
      <img
        alt=""
        className={`${sizeClass} shrink-0 rounded-full object-cover ring-1 ring-border`}
        src={props.project.avatar}
      />
    )
  }

  return (
    <span
      className={`${sizeClass} flex shrink-0 items-center justify-center rounded-full bg-surface-inset font-semibold uppercase text-fg-muted ring-1 ring-border`}
    >
      {readInitial(props.project.name)}
    </span>
  )
}

export function ProjectEmptyState(props: { onCreate: () => void }) {
  const { t } = useI18n()
  return (
    <div className="flex h-full items-center justify-center px-4">
      <EmptyState
        action={
          <Button onClick={props.onCreate} type="button" variant="secondary">
            {t('projects.create')}
          </Button>
        }
        icon={Inbox}
        title={t('projects.empty.title')}
      />
    </div>
  )
}

export function ProjectListSkeleton() {
  return (
    <div className="animate-pulse p-4">
      {[1, 2, 3, 4, 5].map((index) => (
        <div className="mb-4 flex gap-3" key={index}>
          <div className="size-10 rounded-full bg-surface-inset" />
          <div className="flex-1">
            <div className="h-4 w-2/3 rounded bg-surface-inset" />
            <div className="mt-2 h-3 w-full rounded bg-surface-inset" />
          </div>
        </div>
      ))}
    </div>
  )
}

export function ProjectDetailSkeleton() {
  return (
    <section className="flex h-full min-h-0 flex-col bg-surface-card">
      <div
        className={cn(
          'flex shrink-0 items-center border-b border-border px-4',
          APP_SHELL_HEADER_HEIGHT_CLASS,
        )}
      >
        <MobileHeaderAffordance />
        <div className="h-4 w-32 animate-pulse rounded bg-surface-inset" />
      </div>
      <div className="animate-pulse p-6">
        <div className="h-6 w-40 rounded bg-surface-inset" />
        <div className="mt-4 h-4 w-full rounded bg-surface-inset" />
        <div className="mt-2 h-4 w-4/5 rounded bg-surface-inset" />
        <div className="mt-8 h-72 rounded bg-surface-inset" />
      </div>
    </section>
  )
}

export function ProjectSelectPlaceholder(props: { onCreate?: () => void }) {
  const { t } = useI18n()
  return (
    <section className="flex h-full min-h-0 items-center justify-center bg-surface-card p-8">
      <EmptyState
        action={
          props.onCreate ? (
            <Button onClick={props.onCreate} type="button" variant="secondary">
              {t('projects.create')}
            </Button>
          ) : null
        }
        icon={Folder}
        title={t('projects.overview.hint')}
      />
    </section>
  )
}
