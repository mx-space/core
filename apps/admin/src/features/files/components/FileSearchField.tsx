import { Search } from 'lucide-react'
import { useEffect, useRef } from 'react'

import { useI18n } from '~/i18n'
import { isTextInputTarget } from '~/ui/focus-scope/dom-utils'

export function FileSearchField(props: {
  value: string
  onChange: (value: string) => void
}) {
  const { t } = useI18n()
  const inputRef = useRef<HTMLInputElement>(null)
  const placeholder = t('files.search.placeholder')

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.key !== '/') return
      if (isTextInputTarget(event.target)) return
      event.preventDefault()
      inputRef.current?.focus()
    }
    document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [])

  return (
    <div className="relative w-56 max-w-full shrink-0">
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-fg-subtle"
      />
      <input
        aria-label={placeholder}
        className="focus-visible:outline-hidden h-8 w-full rounded border border-border bg-surface-card pl-7 pr-2.5 text-sm text-fg placeholder:text-fg-subtle focus-visible:ring-[3px] focus-visible:ring-accent/15"
        onChange={(event) => props.onChange(event.target.value)}
        placeholder={placeholder}
        ref={inputRef}
        type="search"
        value={props.value}
      />
    </div>
  )
}
