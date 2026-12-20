import { ZodError } from 'zod'
import multer from 'multer'
import type { ErrorRequestHandler } from 'express'
import { Prisma } from '../generated/prisma/index.js'
import { HttpError } from '../shared/http-error.js'

export const errorHandler: ErrorRequestHandler = (
  error,
  _request,
  response,
  _next,
) => {
  void _next

  if (error instanceof HttpError) {
    response.status(error.statusCode).json({
      status: 'error',
      message: error.message,
      ...(error.details !== undefined ? { details: error.details } : {}),
    })
    return
  }

  if (error instanceof ZodError) {
    response.status(400).json({
      status: 'error',
      message: 'Request validation failed.',
      errors: error.issues.map((issue) => ({
        field: issue.path.join('.'),
        message: issue.message,
      })),
    })
    return
  }

  if (error instanceof multer.MulterError) {
    const statusCode = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400
    response.status(statusCode).json({
      status: 'error',
      message:
        error.code === 'LIMIT_FILE_SIZE'
          ? 'Uploaded file exceeds the maximum allowed size.'
          : `File upload error: ${error.message}`,
    })
    return
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2002') {
      response.status(409).json({
        status: 'error',
        message: 'A record with this unique value already exists.',
      })
      return
    }
    if (error.code === 'P2025') {
      response.status(404).json({
        status: 'error',
        message: 'The requested record was not found.',
      })
      return
    }
    if (error.code === 'P2003') {
      response.status(400).json({
        status: 'error',
        message: 'Invalid reference to a related record.',
      })
      return
    }
  }

  if (
    error instanceof SyntaxError &&
    'status' in error &&
    error.status === 400
  ) {
    response.status(400).json({
      status: 'error',
      message: 'The request contains invalid JSON.',
    })
    return
  }

  console.error('Unhandled API error:', error)

  response.status(500).json({
    status: 'error',
    message: 'An unexpected server error occurred.',
  })
}
