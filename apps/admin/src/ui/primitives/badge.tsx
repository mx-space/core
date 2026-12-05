import type { ReactNode } from 'react'

import { cn } from '~/utils/cn'

export type BadgeTone =
  'accent' | 'danger' | 'info' | 'neutral' | 'success' | 'warning'

export type BadgeSize = 'md' | 'sm'

export type BadgeVariant = 'bordered' | 'outline' | 'soft'

export interface BadgeProps {
  children: ReactNode
  className?: string
  pill?: boolean
  size?: BadgeSize
  title?: string
  tone?: BadgeTone
  variant?: BadgeVariant
  'data-testid'?: string
}

const sizeClass: Record<BadgeSize, string> = {
  md: 'px-2 py-1 text-xs',
  sm: 'px-1.5 py-0.5 text-xs',
}

const borderedToneClass: Record<BadgeTone, string> = {
  accent: 'border-accent/40 bg-accent-soft text-accent',
  danger: 'border-danger/30 bg-danger-soft text-danger',
  info: 'border-info/30 bg-info-soft text-info',
  neutral: 'border-border-strong bg-surface-inset text-fg-muted',
  success: 'border-success/30 bg-success-soft text-success',
  warning: 'border-warning/30 bg-warning-soft text-warning',
}

const softToneClass: Record<BadgeTone, string> = {
  accent: 'bg-accent-soft text-accent',
  danger: 'bg-danger-soft text-danger',
  info: 'bg-info-soft text-info',
  neutral: 'bg-surface-inset text-fg-subtle',
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
}

const outlineToneClass: Record<BadgeTone, string> = {
  accent: 'border-accent text-accent',
  danger: 'border-danger/40 text-danger',
  info: 'border-info/40 text-info',
  neutral: 'border-border-strong text-fg-muted',
  success: 'border-success/40 text-success',
  warning: 'border-warning/40 text-warning',
}

function toneClassFor(variant: BadgeVariant, tone: BadgeTone) {
  if (variant === 'soft') return softToneClass[tone]
  if (variant === 'outline') return outlineToneClass[tone]
  return borderedToneClass[tone]
}

export function Badge(props: BadgeProps) {
  const tone = props.tone ?? 'neutral'
  const size = props.size ?? 'md'
  const variant = props.variant ?? 'bordered'
  const hasBorder = variant !== 'soft'

  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1 font-medium leading-none',
        hasBorder && 'border',
        props.pill ? 'rounded-full' : 'rounded-xs',
        sizeClass[size],
        toneClassFor(variant, tone),
        props.className,
      )}
      data-testid={props['data-testid']}
      title={props.title}
    >
      {props.children}
    </span>
  )
}
