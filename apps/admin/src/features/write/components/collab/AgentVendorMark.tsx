import { Bot } from 'lucide-react'

import { type AgentVendor, isAgentVendor } from './agent-vendor'
import anthropic from './vendor-icons/anthropic.svg'
import deepseek from './vendor-icons/deepseek.svg'
import google from './vendor-icons/google.svg'
import lobehub from './vendor-icons/lobehub.svg'
import moonshot from './vendor-icons/moonshot.svg'
import openai from './vendor-icons/openai.svg'
import openrouter from './vendor-icons/openrouter.svg'
import siliconflow from './vendor-icons/siliconflow.svg'
import xai from './vendor-icons/xai.svg'

const MARKS: Record<AgentVendor, { monochrome: boolean; src: string }> = {
  anthropic: { monochrome: false, src: anthropic },
  deepseek: { monochrome: false, src: deepseek },
  google: { monochrome: false, src: google },
  lobehub: { monochrome: true, src: lobehub },
  moonshot: { monochrome: true, src: moonshot },
  openai: { monochrome: true, src: openai },
  openrouter: { monochrome: true, src: openrouter },
  siliconflow: { monochrome: false, src: siliconflow },
  xai: { monochrome: true, src: xai },
}

export function AgentVendorMark(props: { vendor?: string }) {
  if (!isAgentVendor(props.vendor)) {
    return (
      <Bot
        aria-hidden="true"
        className="size-3.5 text-fg-muted"
        data-agent-vendor="unknown"
      />
    )
  }
  const mark = MARKS[props.vendor]
  if (mark.monochrome) {
    const mask = `url("${mark.src}") center / contain no-repeat`
    return (
      <span
        aria-hidden="true"
        className="size-3.5 bg-fg"
        data-agent-vendor={props.vendor}
        style={{ mask, WebkitMask: mask }}
      />
    )
  }
  return (
    <img
      alt=""
      aria-hidden="true"
      className="size-3.5"
      data-agent-vendor={props.vendor}
      src={mark.src}
    />
  )
}
