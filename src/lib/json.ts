export async function readJson<T = Record<string, any>>(
  res: { json: () => Promise<unknown> },
  fallback: T = {} as T,
): Promise<T> {
  try {
    const data = await res.json()
    if (data === null || typeof data !== 'object' || Array.isArray(data)) {
      return fallback
    }
    return data as T
  } catch {
    return fallback
  }
}
