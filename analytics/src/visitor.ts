/**
 * Tells visitors apart without cookies and without storing who they are.
 *
 * The hash mixes the IP address and browser with a random value that is replaced every day, so the
 * same person gets a new hash the next day. Nobody can work out which visitor a hash belonged to
 * without the old value, and only D1's backups still have it, for up to 30 days.
 */
export async function getVisitor(request: Request, db: D1Database): Promise<string> {
  const day = new Date().toISOString().slice(0, 10)
  const newSalt = crypto.getRandomValues(new Uint8Array(16)).toHex()

  const [, , { results }] = await db.batch<{ salt: string }>([
    db.prepare('DELETE FROM salts WHERE day < ?').bind(day),
    db
      .prepare('INSERT INTO salts (day, salt) VALUES (?, ?) ON CONFLICT DO NOTHING')
      .bind(day, newSalt),
    db.prepare('SELECT salt FROM salts WHERE day = ?').bind(day),
  ])

  const ip = request.headers.get('cf-connecting-ip')
  const userAgent = request.headers.get('user-agent')
  const input = new TextEncoder().encode(`${results[0].salt} ${ip} ${userAgent}`)
  const hash = await crypto.subtle.digest('SHA-256', input)

  return new Uint8Array(hash, 0, 8).toHex()
}
