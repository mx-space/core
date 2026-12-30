import { X } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import { useI18n } from '~/i18n'
import { Button } from '~/ui/primitives/button'
import { TextInput } from '~/ui/primitives/text-field'

import { parseTargetLanguageDraft } from './target-language'
import { TtsVoiceField } from './TtsVoiceField'

export interface TtsLangVoice {
  lang: string
  voice: string
}

export function TtsVoiceByLangField(props: {
  model?: string
  onChange: (value: TtsLangVoice[]) => void
  provider?: Parameters<typeof TtsVoiceField>[0]['provider']
  providerId?: string
  value: TtsLangVoice[]
}) {
  const { t } = useI18n()
  const [draft, setDraft] = useState('')

  const add = () => {
    if (!draft.trim()) return
    const parsed = parseTargetLanguageDraft(
      draft,
      props.value.map(({ lang }) => lang),
    )
    if ('error' in parsed) {
      toast.warning(
        parsed.error === 'exists'
          ? t('settings.ai.test.languageExists', { language: parsed.lang })
          : t('settings.ai.test.invalidLanguageCode'),
      )
      return
    }
    props.onChange([...props.value, { lang: parsed.lang, voice: '' }])
    setDraft('')
  }

  const setVoice = (lang: string, voice: string) =>
    props.onChange(
      props.value.map((entry) =>
        entry.lang === lang ? { ...entry, voice } : entry,
      ),
    )

  const remove = (lang: string) =>
    props.onChange(props.value.filter((entry) => entry.lang !== lang))

  return (
    <div className="grid gap-2 text-sm">
      <div className="grid gap-0.5">
        <span className="font-medium text-fg-muted">
          {t('settings.ai.field.voiceByLang')}
        </span>
        <span className="text-xs text-fg-subtle">
          {t('settings.ai.field.voiceByLangHint')}
        </span>
      </div>
      {props.value.map((entry) => (
        <div className="flex items-start gap-2" key={entry.lang}>
          <div className="min-w-0 flex-1">
            <TtsVoiceField
              label={entry.lang}
              model={props.model}
              onChange={(voice) => setVoice(entry.lang, voice)}
              provider={props.provider}
              providerId={props.providerId}
              value={entry.voice}
            />
          </div>
          <Button
            aria-label={t('settings.ai.field.voiceByLangRemove', {
              language: entry.lang,
            })}
            className="mt-6 shrink-0"
            onClick={() => remove(entry.lang)}
            type="button"
            variant="subtle"
          >
            <X aria-hidden="true" className="size-4" />
          </Button>
        </div>
      ))}
      <div className="flex gap-2">
        <TextInput
          aria-label={t('settings.ai.field.voiceByLangAdd')}
          className="min-w-0 flex-1"
          maxLength={16}
          onChange={setDraft}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              add()
            }
          }}
          placeholder={t('settings.ai.test.placeholder')}
          value={draft}
        />
        <Button
          className="shrink-0 whitespace-nowrap"
          disabled={!draft.trim()}
          onClick={add}
          type="button"
          variant="subtle"
        >
          {t('common.add')}
        </Button>
      </div>
    </div>
  )
}
