/**
 * Generates fun, punchy challenge names for SWE-bench problems using Claude Haiku.
 * Falls back to a formatted instance_id if the API key is missing or the call fails.
 */
import Anthropic from '@anthropic-ai/sdk'

export type TitleInput = {
  instanceId: string
  repo: string
  problemStatement: string
}

const SYSTEM_PROMPT = `You generate fun, punchy challenge names for software debugging problems — like LeetCode titles.
Given a GitHub repo and bug description, produce a 3-7 word title that:
- Hints at what is broken without giving away the fix
- Sounds like a puzzle or mission name
- Is catchy and memorable
- Uses the repo/library name when it adds flavor

Good examples:
- "The Vanishing Admin Lookup Key"
- "pytest's Stubborn Conftest Scope"
- "Django's Phantom Migration Path"
- "The ORM That Forgot to Count"
- "Flask's Rogue Cookie Jar"
- "sympy's Infinite Simplification Loop"

Reply ONLY with a JSON array of title strings in the same order as the inputs. No explanation, no markdown.`

function fallback(inp: TitleInput): string {
  // "django__django-11099" → "Django's Django #11099"  (good enough fallback)
  const parts = inp.instanceId.split('__')
  const pkg = parts[0]?.replace(/_/g, '-') ?? ''
  const num = inp.instanceId.match(/-(\d+)$/)?.[1] ?? ''
  const name = pkg.charAt(0).toUpperCase() + pkg.slice(1)
  return num ? `${name} Issue #${num}` : inp.instanceId
}

let _client: Anthropic | null = null
function client() {
  if (!_client) _client = new Anthropic()
  return _client
}

/**
 * Generate fun titles for up to ~30 inputs in a single Claude Haiku call.
 * Returns the same length array as `inputs`.
 */
export async function generateFunTitles(inputs: TitleInput[]): Promise<string[]> {
  if (!inputs.length) return []
  if (!process.env.ANTHROPIC_API_KEY) {
    return inputs.map(fallback)
  }

  const numbered = inputs
    .map(
      (inp, i) =>
        `${i + 1}. repo: ${inp.repo}\n   problem: ${inp.problemStatement.slice(0, 350).replace(/\n+/g, ' ')}`
    )
    .join('\n\n')

  try {
    const msg = await client().messages.create({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 1024,
      system: SYSTEM_PROMPT,
      messages: [{ role: 'user', content: numbered }],
    })

    const text = msg.content[0]?.type === 'text' ? msg.content[0].text.trim() : ''
    // Strip any markdown code fences the model might add
    const cleaned = text.replace(/^```[a-z]*\n?/i, '').replace(/\n?```$/i, '').trim()
    const parsed = JSON.parse(cleaned)
    if (Array.isArray(parsed) && parsed.length === inputs.length) {
      return parsed.map((t, i) =>
        typeof t === 'string' && t.trim() ? t.trim() : fallback(inputs[i]!)
      )
    }
  } catch {
    // fall through to fallback
  }

  return inputs.map(fallback)
}
