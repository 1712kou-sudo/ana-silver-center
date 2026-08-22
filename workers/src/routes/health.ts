import { Hono } from 'hono'
import { successResponse } from '../middleware/response'

const health = new Hono()

health.get('/', (c) => {
  return c.json(successResponse({ status: 'ok', service: 'ana-silver-center-api' }))
})

export default health
