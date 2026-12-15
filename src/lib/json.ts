export async function readJson<T = Record<string, any>>(
  res: { json: () => Promise<unknown> },
  fallback: T = {} as T,
): Promise<T> {
  try {
    const data = await res.json()
    return (data ?? fallback) as T
  } catch {
    return fallback
  }
}
