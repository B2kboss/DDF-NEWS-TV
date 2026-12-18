export async function parseJsonResponse<T = Record<string, unknown>>(
  res: Response,
  fallbackError = 'সার্ভারের সাথে সংযোগ করতে সমস্যা হয়েছে।',
): Promise<T> {
  const rawText = await res.text();
  if (!rawText) {
    if (!res.ok) {
      throw new Error(`${fallbackError} (${res.status})`);
    }
    return {} as T;
  }

  try {
    return JSON.parse(rawText) as T;
  } catch {
    if (!res.ok) {
      throw new Error(`${fallbackError} (HTTP ${res.status})`);
    }
    throw new Error('সার্ভার থেকে সঠিক JSON তথ্য পাওয়া যায়নি।');
  }
}
