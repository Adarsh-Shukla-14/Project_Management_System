export class ApiError extends Error {
  public readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown
}

export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const isFormData = options.body instanceof FormData
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string> | undefined),
  }
  if (!isFormData && options.body !== undefined) {
    headers['Content-Type'] = 'application/json'
  }

  const response = await fetch(path, {
    ...options,
    headers,
    credentials: 'include',
    body: isFormData
      ? (options.body as FormData)
      : options.body !== undefined
        ? JSON.stringify(options.body)
        : undefined,
  })

  if (!response.ok) {
    let message = `Request failed (${response.status})`
    try {
      const payload = (await response.json()) as {
        message?: string
        errors?: Array<{ field: string; message: string }>
      }
      if (payload.errors && payload.errors.length > 0) {
        message = payload.errors.map((e) => `${e.field}: ${e.message}`).join(', ')
      } else if (payload.message) {
        message = payload.message
      }
    } catch {
      // Keep default status message
    }
    throw new ApiError(response.status, message)
  }

  return (await response.json()) as T
}
