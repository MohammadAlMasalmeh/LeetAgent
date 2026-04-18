import { NextResponse } from 'next/server'
import Anthropic from '@anthropic-ai/sdk'
import type {
  MessageParam,
  Tool,
  ToolUseBlock,
  ContentBlockParam,
  ToolResultBlockParam,
} from '@anthropic-ai/sdk/resources/messages'
import { createClient } from '@/lib/supabase/server'
import { resolveSession, httpErrorResponse, HttpError } from '@/lib/sandbox/authz'
import {
  connectSandbox,
  readRepoFile,
  writeRepoFile,
  listRepoFiles,
  runInRepo,
} from '@/lib/sandbox/ops'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const MODEL = 'claude-sonnet-4-6'
const MAX_TOOL_ROUNDS = 20
const OUTPUT_CHAR_CAP = 20_000
const DISPLAY_RESULT_CAP = 2_000

type IncomingMsg = { role: 'user' | 'assistant'; content: string }

const TOOLS: Tool[] = [
  {
    name: 'read_file',
    description:
      'Read a file from the repo (paths are relative to the repo root at /home/user/repo). Returns text content.',
    input_schema: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Repo-relative file path.' },
      },
      required: ['path'],
    },
  },
  {
    name: 'write_file',
    description:
      'Write (overwrite) a file in the repo. Path is repo-relative. Content is the full new file contents.',
    input_schema: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Repo-relative file path.' },
        content: { type: 'string', description: 'New file contents (full replacement).' },
      },
      required: ['path', 'content'],
    },
  },
  {
    name: 'run_cmd',
    description:
      'Run a shell command inside the sandbox. Defaults to running in /home/user/repo. Returns {exitCode, stdout, stderr}. 300s timeout.',
    input_schema: {
      type: 'object',
      properties: {
        cmd: { type: 'string', description: 'Shell command line.' },
        cwd: {
          type: 'string',
          description: 'Optional working directory. Defaults to /home/user/repo.',
        },
      },
      required: ['cmd'],
    },
  },
  {
    name: 'list_files',
    description:
      'List tracked and untracked (non-ignored) files in the repo via git ls-files. Returns newline-separated paths.',
    input_schema: { type: 'object', properties: {} },
  },
]

function truncateMiddle(s: string, cap: number): string {
  if (s.length <= cap) return s
  const keep = Math.floor((cap - 20) / 2)
  return `${s.slice(0, keep)}\n...[truncated ${s.length - cap} chars]...\n${s.slice(s.length - keep)}`
}

export async function POST(request: Request) {
  const apiKey = process.env.ANTHROPIC_API_KEY
  if (!apiKey) {
    return NextResponse.json(
      { error: 'Set ANTHROPIC_API_KEY in .env.local' },
      { status: 501 }
    )
  }

  let body: { sessionId?: string; messages?: IncomingMsg[] }
  try {
    body = (await request.json()) as typeof body
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }
  if (!body.sessionId) {
    return NextResponse.json({ error: 'sessionId required' }, { status: 400 })
  }
  if (!Array.isArray(body.messages) || body.messages.length === 0) {
    return NextResponse.json({ error: 'messages required' }, { status: 400 })
  }

  let sandboxId: string
  let problemId: string
  try {
    ;({ sandboxId, problemId } = await resolveSession(body.sessionId))
  } catch (e) {
    return httpErrorResponse(e)
  }

  // Load problem for system prompt.
  const supabase = await createClient()
  const { data: problem, error: pErr } = await supabase
    .from('problems')
    .select('title, description, repo_name')
    .eq('id', problemId)
    .single()
  if (pErr || !problem) {
    return httpErrorResponse(new HttpError('Problem not found', 404))
  }

  const systemText =
    `You are a coding assistant helping the user solve a SWE-bench problem in an E2B sandbox. ` +
    `The repo is checked out at /home/user/repo. ` +
    `Problem: ${problem.title}. Repo: ${problem.repo_name}. Description:\n${problem.description}\n\n` +
    `Use the tools to read, edit, and run code. Keep responses terse.`

  const userMessages: MessageParam[] = body.messages.map((m) => ({
    role: m.role,
    content: m.content,
  }))

  const client = new Anthropic({ apiKey })
  const encoder = new TextEncoder()

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false
      const send = (obj: unknown) => {
        if (closed) return
        try {
          controller.enqueue(encoder.encode(JSON.stringify(obj) + '\n'))
        } catch {
          /* closed */
        }
      }
      const close = () => {
        if (closed) return
        closed = true
        try {
          controller.close()
        } catch {
          /* already closed */
        }
      }

      try {
        const sbx = await connectSandbox(sandboxId)
        const conversation: MessageParam[] = [...userMessages]

        for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
          const msgStream = client.messages.stream({
            model: MODEL,
            max_tokens: 4096,
            system: [
              {
                type: 'text',
                text: systemText,
                cache_control: { type: 'ephemeral' },
              },
            ],
            tools: TOOLS,
            messages: conversation,
          })

          msgStream.on('text', (delta: string) => {
            if (delta) send({ type: 'text', data: delta })
          })

          const finalMessage = await msgStream.finalMessage()

          // Record the assistant turn verbatim.
          conversation.push({ role: 'assistant', content: finalMessage.content })

          const toolUses = finalMessage.content.filter(
            (b): b is ToolUseBlock => b.type === 'tool_use'
          )

          if (finalMessage.stop_reason !== 'tool_use' || toolUses.length === 0) {
            break
          }

          const toolResults: ToolResultBlockParam[] = []
          for (const tu of toolUses) {
            send({ type: 'tool_use', name: tu.name, input: tu.input })
            let resultText: string
            let isError = false
            try {
              resultText = await executeTool(sbx, tu.name, tu.input)
            } catch (e) {
              isError = true
              resultText = e instanceof Error ? e.message : String(e)
            }
            const capped = truncateMiddle(resultText, OUTPUT_CHAR_CAP)
            send({
              type: 'tool_result',
              name: tu.name,
              output: truncateMiddle(capped, DISPLAY_RESULT_CAP),
            })
            toolResults.push({
              type: 'tool_result',
              tool_use_id: tu.id,
              content: capped,
              is_error: isError || undefined,
            })
          }

          const userTurn: ContentBlockParam[] = toolResults
          conversation.push({ role: 'user', content: userTurn })
        }

        send({ type: 'done' })
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e)
        send({ type: 'error', data: message })
      } finally {
        close()
      }
    },
  })

  return new Response(stream, {
    headers: {
      'Content-Type': 'application/x-ndjson; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      'X-Accel-Buffering': 'no',
    },
  })
}

async function executeTool(
  sbx: Awaited<ReturnType<typeof connectSandbox>>,
  name: string,
  input: unknown
): Promise<string> {
  const args = (input ?? {}) as Record<string, unknown>
  switch (name) {
    case 'read_file': {
      const r = await readRepoFile(sbx, String(args.path ?? ''))
      if (r.encoding === 'base64') {
        return `[binary file, base64]\n${r.content}`
      }
      return r.content
    }
    case 'write_file': {
      await writeRepoFile(sbx, String(args.path ?? ''), String(args.content ?? ''))
      return `ok: wrote ${String(args.path)}`
    }
    case 'run_cmd': {
      const cmd = String(args.cmd ?? '')
      if (!cmd) throw new Error("'cmd' required")
      const cwd = typeof args.cwd === 'string' && args.cwd ? args.cwd : undefined
      const out = await runInRepo(sbx, cmd, cwd)
      return JSON.stringify(
        {
          exitCode: out.exitCode,
          stdout: truncateMiddle(out.stdout, OUTPUT_CHAR_CAP),
          stderr: truncateMiddle(out.stderr, OUTPUT_CHAR_CAP),
        },
        null,
        2
      )
    }
    case 'list_files': {
      const files = await listRepoFiles(sbx)
      return files.join('\n')
    }
    default:
      throw new Error(`Unknown tool: ${name}`)
  }
}
