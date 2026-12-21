import express from 'express'
import { ObjectId } from 'mongodb'
import { equipment, checkout, RequestError } from './validation.js'

export function createApp(items) {
  const app = express()
  app.disable('x-powered-by')
  app.use('/api', express.json({ limit: '8kb' }))
  app.get('/api/items', async (req, res) => {
    res.json(await items.find().sort({ _id: -1 }).toArray())
  })
  app.post('/api/items', async (req, res) => {
    const data = equipment(req.body)
    const item = {
      ...data,
      loan: null,
      history: [{ action: 'Added', at: new Date() }],
    }
    await items.insertOne(item)
    res.status(201).json(item)
  })

  app.param('id', (req, res, next, id) => {
    if (!ObjectId.isValid(id))
      throw new RequestError(400, 'Invalid equipment identifier.')
    req.itemId = new ObjectId(id)
    next()
  })

  // Each write checks the current state and records the event in one atomic update.
  async function transition(req, res, filter, loan, event) {
    const item = await items.findOneAndUpdate(
      { _id: req.itemId, ...filter },
      { $set: { loan }, $push: { history: { $each: [event], $slice: -100 } } },
      { returnDocument: 'after' },
    )
    if (!item) {
      if (!(await items.findOne({ _id: req.itemId })))
        throw new RequestError(404, 'Equipment not found.')
      throw new RequestError(
        409,
        'Loan changed. Refresh the inventory and try again.',
      )
    }
    res.json(item)
  }

  app.post('/api/items/:id/checkout', async (req, res) => {
    const loan = { ...checkout(req.body), id: new ObjectId(), at: new Date() }
    await transition(req, res, { loan: null }, loan, {
      action: 'Checked out',
      ...loan,
    })
  })
  app.post('/api/items/:id/return', async (req, res) => {
    const id = req.body?.loanId
    if (typeof id !== 'string' || !ObjectId.isValid(id))
      throw new RequestError(400, 'Specify a valid loan ID.')
    const current = await items.findOne({ _id: req.itemId })
    if (!current) throw new RequestError(404, 'Equipment not found.')
    await transition(req, res, { 'loan.id': new ObjectId(id) }, null, {
      action: 'Returned',
      at: new Date(),
      borrower: current.loan?.borrower,
    })
  })
  app.use('/api', (req, res) =>
    res.status(404).json({ error: 'Unknown API endpoint.' }),
  )
  app.use((error, req, res, next) => {
    if (error instanceof RequestError)
      return res.status(error.status).json({ error: error.message })
    if (error.code === 11000)
      return res.status(409).json({ error: 'That asset ID already exists.' })
    if (error.status === 413)
      return res.status(413).json({ error: 'Request too large.' })
    if (error.status === 400)
      return res.status(400).json({ error: 'Invalid JSON.' })
    console.error(error.name, error.code)
    res.status(500).json({ error: 'Could not complete request. Please retry.' })
  })
  return app
}
