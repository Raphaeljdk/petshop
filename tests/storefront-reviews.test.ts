import { expect, spyOn, test } from 'bun:test'
import { GET } from '../src/app/api/public/google-reviews/route'

test('a prévia sem credencial oferece o Maps sem consultar produção', async () => {
  const environment = process.env.VERCEL_ENV
  const apiKey = process.env.GOOGLE_PLACES_API_KEY
  const fetchReviews = spyOn(globalThis, 'fetch')
  try {
    process.env.VERCEL_ENV = 'preview'
    delete process.env.GOOGLE_PLACES_API_KEY
    fetchReviews.mockRejectedValue(new Error('A rede deve permanecer isolada.'))
    expect((await GET()).status).toBe(503)
    process.env.VERCEL_ENV = 'production'
    expect((await GET()).status).toBe(503)
    expect(fetchReviews).not.toHaveBeenCalled()
  } finally {
    fetchReviews.mockRestore()
    if (environment === undefined) delete process.env.VERCEL_ENV
    else process.env.VERCEL_ENV = environment
    if (apiKey === undefined) delete process.env.GOOGLE_PLACES_API_KEY
    else process.env.GOOGLE_PLACES_API_KEY = apiKey
  }
})
