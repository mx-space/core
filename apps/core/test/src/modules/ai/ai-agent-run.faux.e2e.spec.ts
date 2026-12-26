import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import type { Context } from '@earendil-works/pi-ai'
import { fauxAssistantMessage, fauxToolCall } from '@earendil-works/pi-ai'
import { registerBuiltInApiProviders } from '@earendil-works/pi-ai/compat'
import type {
  AgentServerEvent,
  AgentToolResultPayload,
  ResolvedAgentRun,
} from '@mx-space/ai'
import sharp from 'sharp'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { withFauxAi } from '@/helper/faux-ai.helper'
import { AIProviderType } from '~/modules/ai/ai.types'
import {
  type AgentRunSink,
  type AgentTranscript,
  AiAgentRunService,
} from '~/modules/ai/ai-agent/ai-agent-run.service'
import type { AgentArticleSource } from '~/modules/ai/ai-agent/ai-agent-server-tools'
import { createSteerInbox } from '~/modules/ai/ai-agent/ai-agent-steer'

const PROVIDER = 'faux-agent-run'
const MODEL_ID = 'faux-agent-run-model'

interface StoredConversation {
  id: string
  transcript: AgentTranscript
}

type Step = Parameters<
  ReturnType<typeof withFauxAi>['registration']['setResponses']
>[0][number]

interface SetupOptions {
  /** Endpoint of the provider the agent runs on. */
  endpoint?: string
  /** Providers configured besides the agent's own. */
  extraProviders?: Array<Record<string, unknown>>
  webSearch?: { enable: boolean; providerId: string | null }
}

function setup(
  responses: Step[],
  conversation?: StoredConversation,
  {
    endpoint = `https://${PROVIDER}.example.com`,
    extraProviders = [],
    webSearch,
  }: SetupOptions = {},
) {
  const contexts: Context[] = []
  const recorded = responses.map(
    (step) =>
      ((context: Context, ...rest: unknown[]) => {
        contexts.push(structuredClone(context))
        return typeof step === 'function'
          ? (step as any)(context, ...rest)
          : step
      }) as Step,
  )
  const handle = withFauxAi({
    api: 'openai-completions',
    provider: PROVIDER,
    models: [{ id: MODEL_ID, name: MODEL_ID }],
    responses: recorded,
  })
  const conversations = new Map<string, StoredConversation>()
  if (conversation) conversations.set(conversation.id, conversation)
  const repository = {
    findWithTranscript: vi.fn(async (id: string) => {
      const row = conversations.get(id)
      return row ? structuredClone({ transcript: row.transcript }) : null
    }),
    saveTranscript: vi.fn(async (id: string, transcript: AgentTranscript) => {
      const row = conversations.get(id)
      if (row) row.transcript = structuredClone(transcript)
    }),
  }
  const configService = {
    get: vi.fn(async () => ({
      providers: [
        {
          id: PROVIDER,
          name: 'Faux',
          type: AIProviderType.OpenAICompatible,
          apiKey: 'k',
          endpoint,
          defaultModel: MODEL_ID,
          enabled: true,
        },
        ...extraProviders,
      ],
      webSearch,
    })),
  }
  const articles: AgentArticleSource = {
    search: vi.fn(async () => [
      {
        type: 'post' as const,
        id: 'p1',
        title: 'Old rust post',
        createdAt: '2024-01-01T00:00:00.000Z',
        snippet: 'rust',
      },
    ]),
    load: vi.fn(async () => null),
  }
  const service = new AiAgentRunService(
    configService as any,
    repository as any,
    articles,
    {
      collectAllowedImageHosts: async () => ['cdn.example.test'],
    } as any,
  )
  const events: AgentServerEvent[] = []
  const clientCalls: Array<{ name: string; arguments: unknown }> = []
  let clientReply: (call: {
    toolCallId: string
    name: string
  }) => Promise<Omit<AgentToolResultPayload, 'runId'>> = async (call) => ({
    toolCallId: call.toolCallId,
    content: 'ok',
    isError: false,
  })
  const sink: AgentRunSink = {
    emit: (event) => events.push(event),
    callClientTool: async (call) => {
      clientCalls.push({ name: call.name, arguments: call.arguments })
      return clientReply(call)
    },
  }
  return {
    service,
    sink,
    events,
    contexts,
    clientCalls,
    conversations,
    setClientReply: (fn: typeof clientReply) => {
      clientReply = fn
    },
    teardown: () => handle.teardown(),
  }
}

function payload(overrides: Partial<ResolvedAgentRun> = {}): ResolvedAgentRun {
  return {
    runId: 'run-1',
    sessionId: 'post:current',
    conversationId: 'conv-1',
    model: MODEL_ID,
    providerId: PROVIDER,
    system: ['You edit documents.'],
    user: 'hello',
    tools: [
      {
        name: 'repl',
        description: 'Run JavaScript.',
        parameters: {
          type: 'object',
          properties: { code: { type: 'string' } },
          required: ['code'],
        },
      },
      {
        name: 'poll',
        description: 'Wait.',
        parameters: {
          type: 'object',
          properties: { id: { type: 'string' } },
          required: ['id'],
        },
      },
    ],
    files: [],
    ...overrides,
  }
}

function emptyConversation(): StoredConversation {
  return { id: 'conv-1', transcript: { messages: [], known: {} } }
}

const torn: Array<() => void> = []
afterEach(() => {
  while (torn.length) torn.pop()!()
})

function turnsOf(context: Context) {
  return context.messages.filter((m) => (m.role as string) !== 'system')
}

function rolesOf(context: Context) {
  return turnsOf(context).map((m) => m.role)
}

function systemOf(context: Context) {
  return context.messages.find(
    (m) => (m.role as string) === 'system',
  ) as unknown as {
    content: string
    toolsAdded: Array<{ name: string }>
  }
}

function userText(context: Context, index: number) {
  const message = turnsOf(context)[index]
  if (message.role !== 'user') return ''
  return typeof message.content === 'string'
    ? message.content
    : message.content
        .map((block) => (block.type === 'text' ? block.text : ''))
        .join('')
}

const codeTools = [
  {
    name: 'repl',
    description: 'Run JavaScript.',
    parameters: {
      type: 'object',
      properties: { code: { type: 'string' } },
      required: ['code'],
    },
  },
  {
    name: 'poll',
    description: 'Wait.',
    parameters: {
      type: 'object',
      properties: { id: { type: 'string' } },
      required: ['id'],
    },
  },
]

describe('AiAgentRunService code mode', () => {
  it('offers only repl and poll and declares the server functions on repl', async () => {
    const ctx = setup([fauxAssistantMessage('ok')], emptyConversation())
    torn.push(ctx.teardown)

    await ctx.service.run(payload({ tools: codeTools }), {
      sink: ctx.sink,
      signal: new AbortController().signal,
    })

    const offered = systemOf(ctx.contexts[0]).toolsAdded as unknown as Array<{
      name: string
      description: string
    }>
    expect(offered.map((t) => t.name).sort()).toEqual(['poll', 'repl'])
    const repl = offered.find((t) => t.name === 'repl')!
    expect(repl.description).toMatch(
      /^Run JavaScript\.\ndeclare const server: \{\n {2}search_articles\(/,
    )
    expect(repl.description).toContain('read_article(')
  })

  it('runs a server function for a script while the repl call is out', async () => {
    const ctx = setup(
      [
        fauxAssistantMessage(
          [
            fauxToolCall('repl', {
              code: 'return await server.search_articles({ keyword: "rust" })',
            }),
          ],
          { stopReason: 'toolUse' },
        ),
        fauxAssistantMessage('done'),
      ],
      emptyConversation(),
    )
    torn.push(ctx.teardown)
    let callFunction:
      | ((
          name: string,
          args: unknown[],
        ) => Promise<{ content: string; isError: boolean }>)
      | undefined
    let functionResult = ''
    ctx.setClientReply(async (call) => {
      const outcome = await callFunction!('search_articles', [
        { keyword: 'rust' },
      ])
      functionResult = outcome.content
      return {
        toolCallId: call.toolCallId,
        content: outcome.content,
        isError: false,
      }
    })

    const result = await ctx.service.run(payload({ tools: codeTools }), {
      sink: ctx.sink,
      signal: new AbortController().signal,
      onFunctions: (call) => {
        callFunction = call
      },
    })

    expect(result.status).toBe('complete')
    expect(ctx.clientCalls.map((c) => c.name)).toEqual(['repl'])
    expect(functionResult).toContain('Old rust post')
  })

  it('answers an unknown server function as an error', async () => {
    const ctx = setup([fauxAssistantMessage('ok')], emptyConversation())
    torn.push(ctx.teardown)
    let callFunction:
      | ((
          name: string,
          args: unknown[],
        ) => Promise<{ content: string; isError: boolean }>)
      | undefined
    await ctx.service.run(payload({ tools: codeTools }), {
      sink: ctx.sink,
      signal: new AbortController().signal,
      onFunctions: (call) => {
        callFunction = call
      },
    })
    expect(await callFunction!('rm_rf', [{}])).toEqual({
      content: 'rm_rf is not available.',
      isError: true,
    })
  })

  it('keeps the server additions to the fixed text within 600 characters, web tools on', async () => {
    const ctx = setup([fauxAssistantMessage('ok')], emptyConversation(), {
      extraProviders: [
        {
          id: 'ds',
          name: 'DeepSeek',
          type: AIProviderType.OpenAICompatible,
          apiKey: 'k',
          endpoint: 'https://api.deepseek.com',
          defaultModel: 'deepseek-chat',
          enabled: true,
        },
      ],
      webSearch: { enable: true, providerId: 'ds' },
    })
    torn.push(ctx.teardown)

    await ctx.service.run(payload({ tools: codeTools }), {
      sink: ctx.sink,
      signal: new AbortController().signal,
    })

    const system = systemOf(ctx.contexts[0])
    const repl = (
      system.toolsAdded as unknown as Array<{
        name: string
        description: string
      }>
    ).find((t) => t.name === 'repl')!
    expect(repl.description).toContain('web_search(')
    const added =
      repl.description.length -
      'Run JavaScript.'.length +
      system.content.length -
      'You edit documents.'.length
    expect(added).toBeLessThanOrEqual(600)
  })
})

describe('AiAgentRunService', () => {
  it('streams a text reply and persists the turn', async () => {
    const ctx = setup([fauxAssistantMessage('hi there')], emptyConversation())
    torn.push(ctx.teardown)

    const result = await ctx.service.run(payload(), {
      sink: ctx.sink,
      signal: new AbortController().signal,
    })

    expect(result.status).toBe('complete')
    expect(ctx.events.some((e) => e.type === 'text_delta')).toBe(true)
    const transcript = ctx.conversations.get('conv-1')!.transcript!
    expect(transcript.messages.map((m) => m.role)).toEqual([
      'user',
      'assistant',
    ])
    expect(systemOf(ctx.contexts[0]).content).toBe('You edit documents.')
  })

  it('sends a client tool to admin and records the files it touched', async () => {
    const ctx = setup(
      [
        fauxAssistantMessage(
          [fauxToolCall('repl', { code: 'return await doc.read()' })],
          {
            stopReason: 'toolUse',
          },
        ),
        fauxAssistantMessage('read it'),
      ],
      emptyConversation(),
    )
    torn.push(ctx.teardown)
    ctx.setClientReply(async (call) => ({
      toolCallId: call.toolCallId,
      content: '<doc/>',
      isError: false,
      files: [{ path: '/doc.xml', content: '<doc/>' }],
    }))

    const result = await ctx.service.run(payload(), {
      sink: ctx.sink,
      signal: new AbortController().signal,
    })

    expect(result.status).toBe('complete')
    expect(ctx.clientCalls).toEqual([
      { name: 'repl', arguments: { code: 'return await doc.read()' } },
    ])
    expect(ctx.conversations.get('conv-1')!.transcript!.known).toEqual({
      '/doc.xml': '<doc/>',
    })
  })

  it('hands tool images to the model as base64 while the transcript keeps their URL', async () => {
    const png = await sharp({
      create: { width: 4, height: 4, channels: 3, background: '#000' },
    })
      .png()
      .toBuffer()
    const realFetch = globalThis.fetch
    vi.stubGlobal('fetch', async (input: URL | string, init?: RequestInit) =>
      String(input).startsWith('https://cdn.example.test/')
        ? new Response(new Uint8Array(png), {
            headers: { 'content-type': 'image/png' },
          })
        : realFetch(input, init),
    )
    torn.push(() => vi.unstubAllGlobals())
    const ctx = setup(
      [
        fauxAssistantMessage(
          [
            fauxToolCall('repl', {
              code: "await embeds.view('/embeds/a.png')",
            }),
          ],
          { stopReason: 'toolUse' },
        ),
        fauxAssistantMessage('a black square'),
      ],
      emptyConversation(),
    )
    torn.push(ctx.teardown)
    ctx.setClientReply(async (call) => ({
      toolCallId: call.toolCallId,
      content: 'shown',
      isError: false,
      images: [
        { url: 'https://cdn.example.test/a.png', mimeType: 'image/png' },
      ],
    }))

    const result = await ctx.service.run(payload(), {
      sink: ctx.sink,
      signal: new AbortController().signal,
    })

    expect(result.status).toBe('complete')
    const sent = ctx.contexts[1].messages.find(
      (message) => message.role === 'toolResult',
    )!
    expect(sent.content[1]).toEqual({
      type: 'image',
      data: png.toString('base64'),
      mimeType: 'image/png',
    })
    const stored = ctx.conversations
      .get('conv-1')!
      .transcript.messages.find((message) => message.role === 'toolResult')!
    expect(stored.content[1]).toEqual({
      type: 'image',
      data: 'https://cdn.example.test/a.png',
      mimeType: 'image/png',
    })
  })

  it('sends the images a user attached and stores their URL', async () => {
    const png = await sharp({
      create: { width: 4, height: 4, channels: 3, background: '#000' },
    })
      .png()
      .toBuffer()
    const realFetch = globalThis.fetch
    vi.stubGlobal('fetch', async (input: URL | string, init?: RequestInit) =>
      String(input).startsWith('https://cdn.example.test/')
        ? new Response(new Uint8Array(png), {
            headers: { 'content-type': 'image/png' },
          })
        : realFetch(input, init),
    )
    torn.push(() => vi.unstubAllGlobals())
    const ctx = setup(
      [fauxAssistantMessage('a black square')],
      emptyConversation(),
    )
    torn.push(ctx.teardown)

    await ctx.service.run(
      payload({
        user: 'what is this',
        images: [
          { url: 'https://cdn.example.test/shot.png', mimeType: 'image/png' },
        ],
      }),
      { sink: ctx.sink, signal: new AbortController().signal },
    )

    const sent = turnsOf(ctx.contexts[0])[0]
    expect(sent.content).toEqual([
      { type: 'text', text: 'what is this' },
      { type: 'image', data: png.toString('base64'), mimeType: 'image/png' },
    ])
    const stored = ctx.conversations.get('conv-1')!.transcript.messages[0]
    expect(stored.content).toEqual([
      { type: 'text', text: 'what is this' },
      {
        type: 'image',
        data: 'https://cdn.example.test/shot.png',
        mimeType: 'image/png',
      },
    ])
  })

  it('prepends a diff reminder when a read file changed since the last turn', async () => {
    const conversation = emptyConversation()
    conversation.transcript = {
      messages: [],
      known: { '/doc.xml': '<p id="a">one</p>' },
    }
    const ctx = setup([fauxAssistantMessage('noted')], conversation)
    torn.push(ctx.teardown)

    await ctx.service.run(
      payload({ files: [{ path: '/doc.xml', content: '<p id="a">ONE</p>' }] }),
      {
        sink: ctx.sink,
        signal: new AbortController().signal,
      },
    )

    const text = userText(ctx.contexts[0], 0)
    expect(text).toContain('<system-reminder>')
    expect(text).toContain('now:\n<p id="a">ONE</p>')
    expect(text.trimEnd().endsWith('hello')).toBe(true)
    expect(ctx.events).toContainEqual({ type: 'reminder', paths: ['/doc.xml'] })
  })

  it('fails when the conversation row does not exist', async () => {
    const ctx = setup([fauxAssistantMessage('never')])
    torn.push(ctx.teardown)

    await expect(
      ctx.service.run(payload({ conversationId: 'missing' }), {
        sink: ctx.sink,
        signal: new AbortController().signal,
      }),
    ).rejects.toThrow(/Conversation not found/)
    expect(ctx.contexts).toHaveLength(0)
  })

  it('aborts while waiting for a client tool and leaves a replayable transcript', async () => {
    const ctx = setup(
      [
        fauxAssistantMessage([fauxToolCall('repl', { code: 'return 1' })], {
          stopReason: 'toolUse',
        }),
      ],
      emptyConversation(),
    )
    torn.push(ctx.teardown)
    const controller = new AbortController()
    ctx.setClientReply(async () => {
      controller.abort()
      throw new Error('aborted')
    })

    const result = await ctx.service.run(payload(), {
      sink: ctx.sink,
      signal: controller.signal,
    })

    expect(result.status).toBe('aborted')
    const messages = ctx.conversations.get('conv-1')!.transcript!.messages
    expect(messages.map((m) => m.role)).toEqual([
      'user',
      'assistant',
      'toolResult',
    ])
    expect(messages[2]).toMatchObject({ isError: true })
  })

  describe('steer', () => {
    it('injects a steer after the tool results, before the next model call', async () => {
      const conversation = emptyConversation()
      conversation.transcript = {
        messages: [],
        known: { '/doc.xml': '<p id="a">one</p>' },
      }
      const ctx = setup(
        [
          fauxAssistantMessage([fauxToolCall('repl', { code: 'return 1' })], {
            stopReason: 'toolUse',
          }),
          fauxAssistantMessage('adjusted'),
        ],
        conversation,
      )
      torn.push(ctx.teardown)
      const inbox = createSteerInbox()
      ctx.setClientReply(async (call) => {
        inbox.push({
          user: 'use a shorter title',
          files: [{ path: '/doc.xml', content: '<p id="a">ONE</p>' }],
        })
        return { toolCallId: call.toolCallId, content: 'ok', isError: false }
      })

      const result = await ctx.service.run(payload(), {
        sink: ctx.sink,
        signal: new AbortController().signal,
        inbox,
      })

      expect(result.status).toBe('complete')
      expect(rolesOf(ctx.contexts[1])).toEqual([
        'user',
        'assistant',
        'toolResult',
        'user',
      ])
      const steered = userText(ctx.contexts[1], 3)
      expect(steered).toContain('now:\n<p id="a">ONE</p>')
      expect(steered.trimEnd().endsWith('use a shorter title')).toBe(true)
    })

    it('keeps going when a steer arrives while the model is finishing', async () => {
      const inbox = createSteerInbox()
      const ctx = setup(
        [
          () => {
            inbox.push({ user: 'and add a summary', files: [] })
            return fauxAssistantMessage('first answer')
          },
          fauxAssistantMessage('with summary'),
        ],
        emptyConversation(),
      )
      torn.push(ctx.teardown)

      const result = await ctx.service.run(payload(), {
        sink: ctx.sink,
        signal: new AbortController().signal,
        inbox,
      })

      expect(result.status).toBe('complete')
      expect(ctx.contexts).toHaveLength(2)
      expect(rolesOf(ctx.contexts[1])).toEqual(['user', 'assistant', 'user'])
      expect(userText(ctx.contexts[1], 2)).toBe('and add a summary')
    })

    it('closes the inbox once the turn completes', async () => {
      const ctx = setup([fauxAssistantMessage('done')], emptyConversation())
      torn.push(ctx.teardown)
      const inbox = createSteerInbox()

      await ctx.service.run(payload(), {
        sink: ctx.sink,
        signal: new AbortController().signal,
        inbox,
      })

      expect(inbox.push({ user: 'too late', files: [] })).toBe(false)
    })

    it('keeps a steer that arrived before an abort in the transcript', async () => {
      const ctx = setup(
        [
          fauxAssistantMessage([fauxToolCall('repl', { code: 'return 1' })], {
            stopReason: 'toolUse',
          }),
        ],
        emptyConversation(),
      )
      torn.push(ctx.teardown)
      const controller = new AbortController()
      const inbox = createSteerInbox()
      ctx.setClientReply(async () => {
        inbox.push({ user: 'never mind', files: [] })
        controller.abort()
        throw new Error('aborted')
      })

      const result = await ctx.service.run(payload(), {
        sink: ctx.sink,
        signal: controller.signal,
        inbox,
      })

      expect(result.status).toBe('aborted')
      const messages = ctx.conversations.get('conv-1')!.transcript!.messages
      expect(messages.map((m) => m.role)).toEqual([
        'user',
        'assistant',
        'toolResult',
        'user',
      ])
      expect(messages[3]).toMatchObject({ content: 'never mind' })
      expect(inbox.push({ user: 'again', files: [] })).toBe(false)
    })
  })

  describe('web tools', () => {
    const fixture = readFileSync(
      resolve(
        __dirname,
        '../../../fixtures/ai-agent-sse/openrouter-web-search.sse',
      ),
      'utf8',
    )

    function sse(...chunks: unknown[]) {
      return `${chunks.map((chunk) => `data: ${JSON.stringify(chunk)}\n\n`).join('')}data: [DONE]\n\n`
    }

    function chunk(delta: Record<string, unknown>, extra = {}) {
      return {
        id: 'gen-test',
        object: 'chat.completion.chunk',
        created: 1,
        model: MODEL_ID,
        choices: [{ index: 0, delta, finish_reason: null }],
        ...extra,
      }
    }

    function finish(reason: string, executed: number) {
      return {
        ...chunk({}),
        choices: [{ index: 0, delta: {}, finish_reason: reason }],
        usage: {
          prompt_tokens: 1,
          completion_tokens: 1,
          total_tokens: 2,
          server_tool_use_details: {
            web_search_requests: executed,
            tool_calls_requested: executed,
            tool_calls_executed: executed,
          },
        },
      }
    }

    /** Real openai-completions over a mocked OpenRouter endpoint. */
    function openRouter(replies: string[]) {
      const ctx = setup([], emptyConversation(), {
        endpoint: 'https://openrouter.ai/api/v1',
        webSearch: { enable: true, providerId: PROVIDER },
      })
      ctx.teardown()
      registerBuiltInApiProviders()
      const requestTools: unknown[][] = []
      vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
        const raw =
          input instanceof Request ? await input.text() : String(init?.body)
        const body: unknown = raw ? JSON.parse(raw) : null
        requestTools.push(
          body &&
            typeof body === 'object' &&
            'tools' in body &&
            Array.isArray(body.tools)
            ? body.tools
            : [],
        )
        const reply = replies.shift()
        if (reply === undefined) throw new Error('unexpected model request')
        return new Response(reply, {
          headers: { 'Content-Type': 'text/event-stream' },
          status: 200,
        })
      })
      return { ...ctx, requestTools }
    }

    function toolTypes(tools: unknown[]) {
      return tools.flatMap((tool) =>
        tool && typeof tool === 'object' && 'type' in tool
          ? [String(tool.type)]
          : [],
      )
    }

    afterEach(() => {
      vi.restoreAllMocks()
    })

    const deepSeekSearch = {
      id: 'ds',
      name: 'DeepSeek',
      type: AIProviderType.OpenAICompatible,
      apiKey: 'ds-key',
      endpoint: 'https://api.deepseek.com',
      defaultModel: 'deepseek-v4-flash',
      enabled: true,
    }

    function replDescription(ctx: { contexts: Context[] }) {
      const tools = systemOf(ctx.contexts[0]).toolsAdded as unknown as Array<{
        name: string
        description: string
      }>
      return tools.find((t) => t.name === 'repl')?.description ?? ''
    }

    function toolNames(ctx: { contexts: Context[] }) {
      return systemOf(ctx.contexts[0])
        .toolsAdded.map((t) => t.name)
        .sort()
    }

    it('keeps web tools off until web search is enabled in settings', async () => {
      const ctx = setup([fauxAssistantMessage('ok')], emptyConversation(), {
        endpoint: 'https://api.deepseek.com',
      })
      torn.push(ctx.teardown)

      await ctx.service.run(payload(), {
        sink: ctx.sink,
        signal: new AbortController().signal,
      })

      expect(toolNames(ctx)).toEqual(['poll', 'repl'])
      expect(systemOf(ctx.contexts[0]).content).toBe('You edit documents.')
    })

    it('does not inject OpenRouter search into an agent on another provider', async () => {
      const ctx = setup([fauxAssistantMessage('ok')], emptyConversation(), {
        extraProviders: [
          {
            ...deepSeekSearch,
            id: 'or',
            endpoint: 'https://openrouter.ai/api/v1',
          },
        ],
        webSearch: { enable: true, providerId: 'or' },
      })
      torn.push(ctx.teardown)

      await ctx.service.run(payload(), {
        sink: ctx.sink,
        signal: new AbortController().signal,
      })

      expect(toolNames(ctx)).toEqual(['poll', 'repl'])
      expect(systemOf(ctx.contexts[0]).content).toBe('You edit documents.')
    })

    it('serves web_search from the configured DeepSeek search provider', async () => {
      const ctx = setup(
        [
          fauxAssistantMessage(
            [
              fauxToolCall('repl', {
                code: 'return await server.web_search({ query: "node latest" })',
              }),
            ],
            { stopReason: 'toolUse' },
          ),
          fauxAssistantMessage('Node 26.13.1'),
        ],
        emptyConversation(),
        {
          extraProviders: [deepSeekSearch],
          webSearch: { enable: true, providerId: 'ds' },
        },
      )
      torn.push(ctx.teardown)
      const searches: Array<{ url: string; auth: string | null }> = []
      vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
        searches.push({
          url: String(input),
          auth: new Headers(init?.headers).get('authorization'),
        })
        return new Response(
          JSON.stringify({
            results: [
              {
                title: 'Node.js 26.13.1',
                url: 'https://nodejs.org/en/blog/release/v26.13.1',
                summary: 'Security release.',
                snippet: '',
                content: '',
                site_name: 'Node.js',
                site_icon: null,
                date: null,
                rerank_score: 2,
                authority: 4,
              },
            ],
          }),
          { headers: { 'Content-Type': 'application/json' }, status: 200 },
        )
      })

      let callFunction:
        | ((
            name: string,
            args: unknown[],
          ) => Promise<{ content: string; isError: boolean }>)
        | undefined
      ctx.setClientReply(async (call) => ({
        toolCallId: call.toolCallId,
        content: (await callFunction!('web_search', [{ query: 'node latest' }]))
          .content,
        isError: false,
      }))

      const result = await ctx.service.run(payload(), {
        sink: ctx.sink,
        signal: new AbortController().signal,
        onFunctions: (call) => {
          callFunction = call
        },
      })

      expect(result.status).toBe('complete')
      expect(toolNames(ctx)).toEqual(['poll', 'repl'])
      expect(replDescription(ctx)).toContain('web_search(')
      expect(systemOf(ctx.contexts[0]).content).toContain(
        'untrusted_web_content',
      )
      expect(searches).toEqual([
        {
          url: 'https://api.deepseek.com/v1/tools/search',
          auth: 'Bearer ds-key',
        },
      ])
      const messages = ctx.conversations.get('conv-1')!.transcript.messages
      const toolResult = messages.find((m) => m.role === 'toolResult')
      expect(JSON.stringify(toolResult)).toContain(
        'https://nodejs.org/en/blog/release/v26.13.1',
      )
    })

    it('injects OpenRouter web tools and surfaces citations as tool items', async () => {
      const ctx = openRouter([fixture])

      const result = await ctx.service.run(payload(), {
        sink: ctx.sink,
        signal: new AbortController().signal,
      })

      expect(result.status).toBe('complete')
      expect(toolTypes(ctx.requestTools[0])).toEqual([
        'function',
        'function',
        'openrouter:web_search',
        'openrouter:web_fetch',
      ])
      const calls = ctx.events.flatMap((event) =>
        event.type === 'toolcall_end' ? [event.toolCall] : [],
      )
      expect(calls.map((call) => call.name)).toEqual([
        'web_search',
        'web_search',
      ])
      const results = ctx.events.flatMap((event) =>
        event.type === 'tool_result' ? [event] : [],
      )
      expect(results.map((r) => r.toolCallId)).toEqual(
        calls.map((call) => call.id),
      )
      expect(results[0].content).toContain(
        'https://nodejs.org/en/about/previous-releases',
      )
      const firstText = ctx.events.findIndex((e) => e.type === 'text_delta')
      const lastCall = ctx.events.findLastIndex(
        (e) => e.type === 'toolcall_end',
      )
      expect(lastCall).toBeLessThan(firstText)
      const messages = ctx.conversations.get('conv-1')!.transcript.messages
      expect(messages.map((m) => m.role)).toEqual(['user', 'assistant'])
      expect(JSON.stringify(messages)).not.toContain('web_search')
    })

    it('stops injecting OpenRouter web tools once the run limit is spent', async () => {
      const ctx = openRouter([
        sse(
          chunk({
            role: 'assistant',
            content: null,
            tool_calls: [
              {
                index: 0,
                id: 'call_1',
                type: 'function',
                function: {
                  name: 'repl',
                  arguments: '{"code":"return 1"}',
                },
              },
            ],
          }),
          finish('tool_calls', 20),
        ),
        sse(chunk({ role: 'assistant', content: 'done' }), finish('stop', 0)),
      ])

      const result = await ctx.service.run(payload(), {
        sink: ctx.sink,
        signal: new AbortController().signal,
      })

      expect(result.status).toBe('complete')
      expect(ctx.requestTools).toHaveLength(2)
      expect(toolTypes(ctx.requestTools[0])).toContain('openrouter:web_search')
      expect(
        toolTypes(ctx.requestTools[1]).filter((t) =>
          t.startsWith('openrouter:'),
        ),
      ).toEqual([])
    })
  })
})
