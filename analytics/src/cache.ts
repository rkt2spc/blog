/** Loads a value, and reuses it for a minute. */
export async function getCached<T>(
  key: URL,
  ctx: ExecutionContext,
  load: () => Promise<T>
): Promise<T> {
  const cached = await caches.default.match(key)
  if (cached) return cached.json<T>()

  const value = await load()
  const response = Response.json(value, { headers: { 'Cache-Control': 'max-age=60' } })
  ctx.waitUntil(caches.default.put(key, response))
  return value
}
