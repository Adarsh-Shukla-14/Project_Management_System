import type { RequestHandler } from 'express'

export const notFoundHandler: RequestHandler = (_request, response) => {
  response.status(404).json({
    status: 'error',
    message: 'The requested API route was not found.',
  })
}
