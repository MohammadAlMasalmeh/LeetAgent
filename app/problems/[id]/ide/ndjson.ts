// Helper to consume NDJSON streaming responses.
export async function readNdjsonStream<T = unknown>(
  res: Response,
  onEvent: (evt: T) => void,
  onError?: (err: unknown) => void,
): Promise<void> {
  if (!res.body) {
    onError?.(new Error('No response body'))
    return
  }
  const reader = res.body.getReader()
  const decoder = new TextDecoder('utf-8')
  let buffer = ''
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      let idx: number
      while ((idx = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, idx).trim()
        buffer = buffer.slice(idx + 1)
        if (!line) continue
        try {
          onEvent(JSON.parse(line) as T)
        } catch (e) {
          onError?.(e)
        }
      }
    }
    const tail = buffer.trim()
    if (tail) {
      try {
        onEvent(JSON.parse(tail) as T)
      } catch (e) {
        onError?.(e)
      }
    }
  } catch (e) {
    onError?.(e)
  }
}
