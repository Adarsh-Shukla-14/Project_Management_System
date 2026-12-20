import { describe, expect, it } from 'vitest'
import request from 'supertest'
import app from '../src/app.js'

describe('GET /api/health', () => {
  it('returns a healthy backend response', async () => {
    const response = await request(app).get('/api/health')

    expect(response.status).toBe(200)

    expect(response.body).toEqual({
      status: 'ok',
      service: 'project-management-backend',
    })
  })
})

describe('Unknown API routes', () => {
  it('returns a 404 response for unknown routes', async () => {
    const response = await request(app).get('/api/unknown')

    expect(response.status).toBe(404)

    expect(response.body).toEqual({
      status: 'error',
      message: 'The requested API route was not found.',
    })
  })
})

describe('Malformed JSON requests', () => {
  it('returns a controlled error for malformed JSON', async () => {
    const response = await request(app)
      .post('/api/health')
      .set('Content-Type', 'application/json')
      .send('{"invalid":')

    expect(response.status).toBe(400)

    expect(response.body).toEqual({
      status: 'error',
      message: 'The request contains invalid JSON.',
    })
  })
})
