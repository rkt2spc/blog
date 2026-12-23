/** Loads a value, and reuses it for a minute. `undefined` isn't kept. */
export async function getCached<T>(
  key: URL,
  ctx: ExecutionContext,
  load: () => Promise<T | undefined>
): Promise<T | undefined> {
  const cached = await caches.default.match(key)
  if (cached) return cached.json<T>()

  const value = await load()
  if (value !== undefined) {
    const response = Response.json(value, { headers: { 'Cache-Control': 'max-age=60' } })
    ctx.waitUntil(caches.default.put(key, response))
  }
  return value
}
