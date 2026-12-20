export class HttpError extends Error {
  public readonly statusCode: number
  public readonly details?: unknown

  constructor(statusCode: number, message: string, details?: unknown) {
    super(message)
    this.name = 'HttpError'
    this.statusCode = statusCode
    this.details = details
  }
}

export function badRequest(message: string, details?: unknown): HttpError {
  return new HttpError(400, message, details)
}

export function unauthorized(message = 'Authentication is required.'): HttpError {
  return new HttpError(401, message)
}

export function forbidden(message = 'You do not have permission to perform this action.'): HttpError {
  return new HttpError(403, message)
}

export function notFound(message = 'The requested resource was not found.'): HttpError {
  return new HttpError(404, message)
}

export function conflict(message: string): HttpError {
  return new HttpError(409, message)
}
