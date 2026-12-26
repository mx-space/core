import { Check, ImageOff } from 'lucide-react'

import type { ImagePreset } from '~/api/ai-image'
import { useI18n } from '~/i18n'
import { cn } from '~/utils/cn'

import { COVER_PRESET_SAMPLES } from './cover-preset-samples'
import type { CoverGenerationMode } from './use-cover-generation'

interface CoverPresetPickerProps {
  mode: CoverGenerationMode
  presetId: string
  presets: ImagePreset[]
  presetsLoading: boolean
  setPresetId: (id: string) => void
}

export function CoverPresetPicker(props: CoverPresetPickerProps) {
  const { t } = useI18n()
  const inactive = props.mode === 'manual'
  const selectedSample = inactive
    ? undefined
    : COVER_PRESET_SAMPLES[props.presetId]

  return (
    <div className="space-y-1.5">
      <span className="text-xs font-medium text-fg-muted">
        {t('write.coverGeneration.presetLabel')}
      </span>
      {props.presets.length > 0 ? (
        <div className="grid grid-cols-2 gap-2">
          {props.presets.map((preset) => {
            const active = !inactive && preset.id === props.presetId
            const sample = COVER_PRESET_SAMPLES[preset.id]
            const name = sample ? t(sample.nameKey) : preset.label
            return (
              <button
                aria-pressed={active}
                className={cn(
                  'group relative rounded-md border p-1 text-left transition-colors',
                  'focus-visible:outline-hidden focus-visible:ring-[3px] focus-visible:ring-accent/15',
                  inactive
                    ? 'cursor-not-allowed border-border bg-surface-inset opacity-60'
                    : active
                      ? 'border-accent bg-surface-card ring-[3px] ring-accent/15'
                      : 'border-border bg-surface-card hover:border-border-strong',
                )}
                data-preset-id={preset.id}
                disabled={inactive}
                key={preset.id}
                onClick={() => props.setPresetId(preset.id)}
                type="button"
              >
                <span className="relative block overflow-hidden rounded-xs bg-surface-inset">
                  {sample ? (
                    <img
                      alt=""
                      className="aspect-video w-full object-cover"
                      decoding="async"
                      loading="lazy"
                      src={sample.image}
                    />
                  ) : (
                    <span className="flex aspect-video w-full items-center justify-center text-fg-subtle">
                      <ImageOff aria-hidden="true" className="size-5" />
                    </span>
                  )}
                  {active ? (
                    <span className="shadow-xs absolute right-1.5 top-1.5 flex size-5 items-center justify-center rounded-full bg-accent text-white">
                      <Check aria-hidden="true" className="size-3" />
                    </span>
                  ) : null}
                </span>
                <span className="flex min-w-0 items-baseline gap-1.5 px-1 pb-0.5 pt-1.5">
                  <span className="truncate text-sm font-medium text-fg">
                    {name}
                  </span>
                  {sample && name !== preset.label ? (
                    <span className="truncate text-xs text-fg-subtle">
                      {preset.label}
                    </span>
                  ) : null}
                </span>
              </button>
            )
          })}
        </div>
      ) : (
        <span className="text-xs text-fg-subtle">
          {props.presetsLoading
            ? t('write.coverGeneration.presetsLoading')
            : t('write.coverGeneration.presetsEmpty')}
        </span>
      )}
      {selectedSample ? (
        <p className="text-xs leading-5 text-fg-muted" data-preset-description>
          {t(selectedSample.descriptionKey)}
        </p>
      ) : null}
      {inactive ? (
        <p className="text-xs text-fg-subtle">
          {t('write.coverGeneration.leftPresetHint')}
        </p>
      ) : null}
    </div>
  )
}
