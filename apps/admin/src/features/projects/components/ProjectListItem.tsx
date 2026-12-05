import { ExternalLink } from 'lucide-react'

import type { ProjectModel } from '~/models/project'

import { formatDate } from '../utils/projects'
import { ProjectAvatar } from './ProjectPrimitives'

export function ProjectListItem(props: {
  onSelect: () => void
  project: ProjectModel
  selected: boolean
}) {
  return (
    <button
      className={[
        'flex w-full items-center gap-3 border-b border-border px-4 py-3 text-left transition-colors last:border-b-0',
        props.selected
          ? 'bg-surface-inset text-fg shadow-[inset_2px_0_0_var(--color-accent)]'
          : 'hover:bg-surface-inset',
      ].join(' ')}
      onClick={props.onSelect}
      type="button"
    >
      <ProjectAvatar project={props.project} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="truncate text-sm font-medium text-fg">
            {props.project.name}
          </span>
          {props.project.projectUrl ? (
            <ExternalLink
              aria-hidden="true"
              className="size-3 shrink-0 text-fg-subtle"
            />
          ) : null}
        </span>
        {props.project.description ? (
          <span className="mt-0.5 block truncate text-xs text-fg-muted">
            {props.project.description}
          </span>
        ) : null}
        <time
          className="mt-1 block text-xs text-fg-subtle"
          dateTime={props.project.createdAt}
        >
          {formatDate(props.project.createdAt)}
        </time>
      </span>
    </button>
  )
}
