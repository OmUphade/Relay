import { categories, today } from '../shared.js'

export class RequestError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

function field(value, label, max) {
  const text = typeof value === 'string' ? value.trim() : ''
  if (!text || text.length > max)
    throw new RequestError(
      400,
      label + ' must contain 1–' + max + ' characters.',
    )
  return text
}

export function equipment(body) {
  const name = field(body?.name, 'Name', 80)
  const tag = field(body.tag, 'Asset ID', 20).toUpperCase()
  if (!/^[A-Z0-9][A-Z0-9-]*$/.test(tag))
    throw new RequestError(
      400,
      'Use letters, digits and hyphens for the asset ID.',
    )
  if (!categories.includes(body.category))
    throw new RequestError(400, 'Select a valid category.')
  return { name, tag, category: body.category }
}

export function checkout(body) {
  const borrower = field(body?.borrower, 'Borrower', 60)
  const due = field(body.due, 'Due date', 10)
  const date = new Date(due)
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(due) ||
    !Number.isFinite(+date) ||
    date.toISOString().slice(0, 10) !== due ||
    due < today()
  ) {
    throw new RequestError(
      400,
      'Enter a valid due date of today or later (UTC).',
    )
  }
  return { borrower, due }
}
