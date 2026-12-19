/** Yields decoded text chunks from a streamed fetch Response. Throws on HTTP errors and broken streams. */
export async function* readTextStream(response: Response): AsyncGenerator<string> {
  if (!response.ok || !response.body) throw new Error(`HTTP ${response.status}: ${await response.text()}`);
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let finished = false;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const text = decoder.decode(value, { stream: true });
      if (text) yield text;
    }
    finished = true;
    const tail = decoder.decode();
    if (tail) yield tail;
  } finally {
    // If the consumer stopped early, cancel the body so the connection closes.
    if (!finished) await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

/** Starts the summary request. Every library build uses this same call. */
export function fetchSummary(ticketId: string, signal: AbortSignal): Promise<Response> {
  return fetch(`${import.meta.env.VITE_API ?? 'http://localhost:8791'}/api/summary/${ticketId}`, { method: 'POST', signal });
}
