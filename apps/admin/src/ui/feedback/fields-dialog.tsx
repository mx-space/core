import type { ReactNode } from 'react'
import { useState } from 'react'

import { useI18n } from '~/i18n'
import { ModalFooter, ModalTitle } from '~/ui/feedback/modal'
import { present, useModal } from '~/ui/feedback/modal-imperative'
import { Button } from '~/ui/primitives/button'

export interface DialogField {
  defaultValue?: string
  label: ReactNode
  multiline?: boolean
  name: string
  required?: boolean
}

export interface FieldsDialogOptions {
  confirmText?: ReactNode
  description?: ReactNode
  fields: DialogField[]
  title: ReactNode
}

const controlClassName =
  'w-full rounded-sm border border-border-strong bg-surface-card px-2.5 text-sm text-fg outline-hidden focus-visible:border-accent'

function FieldsDialog(props: FieldsDialogOptions) {
  const modal = useModal<Record<string, string>>()
  const { t } = useI18n()
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      props.fields.map((field) => [field.name, field.defaultValue ?? '']),
    ),
  )
  const blocked = props.fields.some(
    (field) => field.required && !values[field.name]?.trim(),
  )

  const submit = () => {
    if (!blocked) modal.close(values)
  }

  return (
    <form
      className="flex w-full flex-col"
      onSubmit={(event) => {
        event.preventDefault()
        submit()
      }}
    >
      <div className="px-6 pt-5 pb-2">
        <ModalTitle className="text-lg leading-snug font-semibold text-fg">
          {props.title}
        </ModalTitle>
      </div>
      {props.description ? (
        <p className="px-6 pb-2 text-sm text-fg-muted">{props.description}</p>
      ) : null}
      <div className="flex max-h-[60vh] flex-col gap-4 overflow-y-auto px-6 pt-2 pb-4">
        {props.fields.map((field, index) => {
          const update = (value: string) =>
            setValues((current) => ({ ...current, [field.name]: value }))
          return (
            <label className="flex flex-col gap-1.5" key={field.name}>
              <span className="text-xs font-medium text-fg-muted">
                {field.label}
              </span>
              {field.multiline ? (
                <textarea
                  autoFocus={index === 0}
                  className={`${controlClassName} min-h-32 py-2`}
                  name={field.name}
                  onChange={(event) => update(event.target.value)}
                  value={values[field.name]}
                />
              ) : (
                <input
                  autoFocus={index === 0}
                  className={`${controlClassName} h-8`}
                  name={field.name}
                  onChange={(event) => update(event.target.value)}
                  value={values[field.name]}
                />
              )}
            </label>
          )
        })}
      </div>
      <ModalFooter>
        <Button onClick={() => modal.close()} type="button" variant="secondary">
          {t('common.cancel')}
        </Button>
        <Button disabled={blocked} type="submit">
          {props.confirmText ?? t('common.save')}
        </Button>
      </ModalFooter>
    </form>
  )
}

export async function fieldsDialog(
  options: FieldsDialogOptions,
): Promise<Record<string, string> | null> {
  const result = await present<FieldsDialogOptions, Record<string, string>>(
    FieldsDialog,
    options,
    { modalProps: { popupStyle: { width: 'min(92vw, 34rem)' } } },
  )
  return result ?? null
}
