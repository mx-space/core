import type { ReactNode } from 'react'
import { useCallback, useContext, useEffect, useRef } from 'react'
import type { BlockerFunction } from 'react-router'
import { UNSAFE_DataRouterContext, useBlocker } from 'react-router'

import { useI18n } from '~/i18n'
import { ModalFooter, ModalTitle } from '~/ui/feedback/modal'
import { present, useModal } from '~/ui/feedback/modal-imperative'
import { Button } from '~/ui/primitives/button'

type UnsavedChoice = 'cancel' | 'discard' | 'save'

interface UnsavedDialogProps {
  canSave: boolean
  description?: ReactNode
  title?: ReactNode
}

function UnsavedDialog(props: UnsavedDialogProps) {
  const modal = useModal<UnsavedChoice>()
  const { t } = useI18n()
  return (
    <div className="flex w-full flex-col">
      <div className="px-6 pt-5 pb-2">
        <ModalTitle className="text-lg leading-snug font-semibold text-fg">
          {props.title ?? t('unsaved.title')}
        </ModalTitle>
      </div>
      <div className="px-6 pb-4 text-sm text-fg-muted">
        {props.description ?? t('unsaved.description')}
      </div>
      <ModalFooter className="justify-between">
        <Button onClick={() => modal.close('cancel')} variant="ghost">
          {t('common.cancel')}
        </Button>
        <div className="flex gap-2">
          <Button
            autoFocus={!props.canSave}
            onClick={() => modal.close('discard')}
            variant="secondary"
          >
            {t('unsaved.discard')}
          </Button>
          {props.canSave ? (
            <Button autoFocus onClick={() => modal.close('save')}>
              {t('unsaved.saveAndContinue')}
            </Button>
          ) : null}
        </div>
      </ModalFooter>
    </div>
  )
}

export async function askUnsaved(
  options: UnsavedDialogProps,
): Promise<UnsavedChoice> {
  const choice = await present<UnsavedDialogProps, UnsavedChoice>(
    UnsavedDialog,
    options,
    { modalProps: { popupStyle: { width: 'min(92vw, 28rem)' } } },
  )
  return choice ?? 'cancel'
}

export interface UnsavedGuardOptions {
  description?: ReactNode
  onDiscard?: () => void
  onSave?: () => Promise<boolean | void>
  title?: ReactNode
}

export function useUnsavedGuard(dirty: boolean, options?: UnsavedGuardOptions) {
  const optionsRef = useRef(options)
  optionsRef.current = options
  const dirtyRef = useRef(dirty)
  dirtyRef.current = dirty

  const blocker = useBlocker(
    useCallback<BlockerFunction>(
      ({ currentLocation, nextLocation }) =>
        dirtyRef.current &&
        (currentLocation.pathname !== nextLocation.pathname ||
          currentLocation.search !== nextLocation.search),
      [],
    ),
  )

  const router = useContext(UNSAFE_DataRouterContext)?.router

  useEffect(() => {
    if (blocker.state !== 'blocked') return
    let cancelled = false
    const current = optionsRef.current
    void askUnsaved({
      canSave: current?.onSave != null,
      description: current?.description,
      title: current?.title,
    }).then(async (choice) => {
      if (cancelled) return
      if (choice === 'discard') {
        current?.onDiscard?.()
        dirtyRef.current = false
        return blocker.proceed()
      }
      if (choice === 'save' && current?.onSave) {
        const saved = await current.onSave().catch(() => false)
        const stillBlocked = router
          ? [...router.state.blockers.values()].some(
              (entry) => entry.state === 'blocked',
            )
          : true
        if (!stillBlocked) return
        if (saved !== false) return blocker.proceed()
      }
      blocker.reset()
    })
    return () => {
      cancelled = true
    }
  }, [blocker, router])

  useEffect(() => {
    if (!dirty) return
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [dirty])

  const markSaved = useCallback(() => {
    dirtyRef.current = false
  }, [])

  return { markSaved }
}
