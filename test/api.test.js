import { before, after, test } from 'node:test'
import assert from 'node:assert/strict'
import { MongoMemoryServer } from 'mongodb-memory-server-core'
import { connect } from '../server/db.js'
import { createApp } from '../server/app.js'
import { today, status } from '../shared.js'

let mongo, db, server, url
before(async () => {
  mongo = await MongoMemoryServer.create({
    binary: { version: '7.0.24' },
    instance: { args: process.platform === 'win32' ? [] : ['--nounixsocket'] },
  })
  db = await connect(mongo.getUri('relay_test'))
  server = createApp(db.items).listen(0, '127.0.0.1')
  await new Promise((resolve) => server.once('listening', resolve))
  url = 'http://127.0.0.1:' + server.address().port + '/api/items'
})
after(async () => {
  server?.close()
  await db?.close()
  await mongo?.stop()
})
async function request(path = '', body) {
  const response = await fetch(
    url + path,
    body === undefined
      ? {}
      : {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        },
  )
  return { code: response.status, data: await response.json() }
}
const camera = { name: ' Sony ', category: 'Camera', tag: 'cam-01' }
const loan = { borrower: 'Alex', due: today() }
test('required fields, types, category and asset format', async () => {
  for (const bad of [
    { name: ' ' },
    { tag: '--' },
    { category: 'unknown' },
    { name: { $gt: 1 } },
  ]) {
    assert.equal((await request('', { ...camera, ...bad })).code, 400)
  }
})
test('normalization, unique index and persistence', async () => {
  const { code, data } = await request('', camera)
  assert.equal(code, 201)
  assert.equal(data.name, 'Sony')
  assert.equal(data.tag, 'CAM-01')
  assert.equal((await request('', { ...camera, tag: 'CAM-01' })).code, 409)
  assert.equal((await request()).data[0]._id, data._id)
  assert.equal(await db.items.countDocuments({ tag: data.tag }), 1)
})
test('simultaneous duplicate tags differing only by case and whitespace', async () => {
  const results = await Promise.all([
    request('', { ...camera, tag: ' dup-02 ' }),
    request('', { ...camera, tag: 'DUP-02' }),
  ])
  assert.deepEqual(results.map((result) => result.code).sort(), [201, 409])
  assert.equal(await db.items.countDocuments({ tag: 'DUP-02' }), 1)
})
test('invalid IDs, missing records and invalid due dates', async () => {
  assert.equal((await request('/bad/checkout', loan)).code, 400)
  const path = '/000000000000000000000000/checkout'
  assert.equal((await request(path, loan)).code, 404)
  for (const due of ['2001-01-01', '2099-02-30', 'abc'])
    assert.equal((await request(path, { ...loan, due })).code, 400)
  assert.equal((await request(path, { ...loan, borrower: ' ' })).code, 400)
})
test('simultaneous checkouts, returns, stale requests and event consistency', async () => {
  const path = '/' + (await request('', { ...camera, tag: 'B' })).data._id
  const issue = () => request(path + '/checkout', loan)
  const giveBack = (loanId) => request(path + '/return', { loanId })
  const results = await Promise.all([issue(), issue()])
  assert.deepEqual(results.map((r) => r.code).sort(), [200, 409])
  const first = results.find((r) => r.code === 200).data.loan.id
  assert.equal((await giveBack(first)).data.loan, null)
  assert.equal((await giveBack(first)).code, 409)
  const second = (await issue()).data.loan.id
  assert.equal((await giveBack(first)).code, 409)
  const stored = await db.items.findOne({ tag: 'B' })
  assert.equal(stored.loan.id.toString(), second)
  assert.deepEqual(
    stored.history.map((e) => e.action),
    ['Added', 'Checked out', 'Returned', 'Checked out'],
  )
})
test('simultaneous returns clear the loan and record exactly one return', async () => {
  const { data: item } = await request('', { ...camera, tag: 'RETURN-RACE' })
  const path = '/' + item._id
  const checkedOut = await request(path + '/checkout', loan)
  const loanId = checkedOut.data.loan.id

  const results = await Promise.all([
    request(path + '/return', { loanId }),
    request(path + '/return', { loanId }),
  ])
  assert.deepEqual(results.map((result) => result.code).sort(), [200, 409])

  const stored = await db.items.findOne({ tag: 'RETURN-RACE' })
  assert.equal(stored.loan, null)
  assert.deepEqual(
    stored.history.map((event) => event.action),
    ['Added', 'Checked out', 'Returned'],
  )
})
test('due dates remain current until the end of the UTC day', () => {
  assert.equal(status({ loan }, today()), 'Checked out')
  assert.equal(status({ loan }, '9999-12-31'), 'Overdue')
  assert.equal(status({ loan: null }), 'Available')
})

test('a full history drops the oldest entry and keeps the new checkout', async () => {
  const { data } = await request('', { ...camera, tag: 'HISTORY' })
  const history = Array.from({ length: 100 }, (_, index) => ({
    action: 'Returned',
    borrower: String(index),
    at: new Date(index),
  }))
  await db.items.updateOne({ tag: data.tag }, { $set: { history } })
  const result = await request('/' + data._id + '/checkout', loan)
  assert.equal(result.code, 200)
  assert.equal(result.data.history.length, 100)
  assert.equal(result.data.history[0].borrower, '1')
  assert.equal(result.data.history.at(-1).action, 'Checked out')
})

test('an item becomes overdue at the next UTC date across a year boundary', () => {
  const item = { loan: { due: '2026-12-31' } }
  assert.equal(status(item, '2026-12-30'), 'Checked out')
  assert.equal(status(item, '2026-12-31'), 'Checked out')
  assert.equal(status(item, '2027-01-01'), 'Overdue')
})

test('oversized payloads, malformed JSON and unknown API routes return proper errors', async () => {
  const apiBase = url.replace(/\/items$/, '')
  const oversized = await request('', {
    name: 'A'.repeat(9000),
    category: 'Camera',
    tag: 'BIG-01',
  })
  assert.equal(oversized.code, 413)

  const malformed = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{invalid json',
  })
  assert.equal(malformed.status, 400)

  const unknown = await fetch(apiBase + '/unknown')
  assert.equal(unknown.status, 404)
})

test('return rejects invalid loanId, missing equipment and already-available items', async () => {
  const { data } = await request('', { ...camera, tag: 'RET-EDGE' })
  for (const loanId of [undefined, 123, 'not-an-id']) {
    assert.equal((await request('/' + data._id + '/return', { loanId })).code, 400)
  }
  const unusedId = '000000000000000000000001'
  assert.equal(
    (await request('/000000000000000000000000/return', { loanId: unusedId })).code,
    404,
  )
  assert.equal(
    (await request('/' + data._id + '/return', { loanId: unusedId })).code,
    409,
  )
})
