export async function request(path = '', body) {
  let response
  try {
    response = await fetch('/api/items' + path, {
      signal: AbortSignal.timeout(12000),
      ...(body && {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }),
    })
  } catch {
    throw new Error('Connection lost. Refresh to check the latest inventory.')
  }
  const data = await response.json().catch(() => null)
  if (!response.ok || !data)
    throw new Error(
      data?.error || 'Unexpected response. Refresh and try again.',
    )
  return data
}
