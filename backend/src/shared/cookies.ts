import type { Request, Response } from 'express'
import { env } from '../config/env.js'

export function parseCookies(header: string | undefined): Record<string, string> {
  const cookies: Record<string, string> = {}
  if (!header) {
    return cookies
  }

  for (const part of header.split(';')) {
    const idx = part.indexOf('=')
    if (idx <= 0) {
      continue
    }
    const key = part.slice(0, idx).trim()
    const rawValue = part.slice(idx + 1).trim()
    if (!key) {
      continue
    }
    try {
      cookies[key] = decodeURIComponent(rawValue)
    } catch {
      cookies[key] = rawValue
    }
  }
  return cookies
}

export function extractSessionToken(request: Request): string | null {
  const authHeader = request.headers.authorization
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim()
    if (bearer.length > 0) {
      return bearer
    }
  }

  const cookies = parseCookies(request.headers.cookie)
  const cookieToken = cookies[env.SESSION_COOKIE_NAME]
  return cookieToken && cookieToken.length > 0 ? cookieToken : null
}

export function setSessionCookie(response: Response, token: string, expiresAt: Date): void {
  const parts = [
    `${env.SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Expires=${expiresAt.toUTCString()}`,
  ]
  if (env.NODE_ENV === 'production') {
    parts.push('Secure')
  }
  response.setHeader('Set-Cookie', parts.join('; '))
}

export function clearSessionCookie(response: Response): void {
  const parts = [
    `${env.SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0',
  ]
  if (env.NODE_ENV === 'production') {
    parts.push('Secure')
  }
  response.setHeader('Set-Cookie', parts.join('; '))
}
