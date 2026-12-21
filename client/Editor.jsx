import React, { useRef, useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { categories, today } from '../shared.js'
import { request } from './api.js'

export default function Editor({ item, close, save }) {
  const dialog = useRef()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const title = !item
    ? 'Add equipment'
    : item.loan
      ? 'Return equipment'
      : 'Check out'
  useEffect(() => {
    dialog.current.showModal()
  }, [])
  async function submit(event) {
    event.preventDefault()
    const data = Object.fromEntries(new FormData(event.currentTarget))
    setBusy(true)
    setError('')
    try {
      const path = item
        ? '/' + item._id + (item.loan ? '/return' : '/checkout')
        : ''
      save(await request(path, item?.loan ? { loanId: item.loan.id } : data))
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }
  return (
    <dialog
      ref={dialog}
      aria-labelledby="title"
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) close()
      }}
    >
      <form onSubmit={submit} aria-busy={busy}>
        <header>
          <h2 id="title">{title}</h2>
          <button
            type="button"
            aria-label="Close"
            disabled={busy}
            onClick={close}
          >
            <X />
          </button>
        </header>
        {item && (
          <p>
            <strong>{item.name}</strong> · {item.tag}
          </p>
        )}
        {!item ? (
          <>
            <label>
              Equipment name
              <input
                name="name"
                maxLength="80"
                required
                autoFocus
                placeholder="e.g. Sony FX3"
              />
            </label>
            <label>
              Asset ID
              <input
                name="tag"
                maxLength="20"
                required
                placeholder="e.g. CAM-015"
              />
            </label>
            <label>
              Category
              <select name="category">
                {categories.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
          </>
        ) : item.loan ? (
          <p>
            Confirm that {item.loan.borrower} has brought this item back. It
            will be available immediately.
          </p>
        ) : (
          <>
            <label>
              Borrower name
              <input
                name="borrower"
                maxLength="60"
                required
                autoFocus
                placeholder="Full name"
              />
            </label>
            <label>
              Due date (UTC)
              <input type="date" name="due" min={today()} required />
            </label>
          </>
        )}
        {error && <p role="alert">{error}</p>}
        <footer>
          <button type="button" disabled={busy} onClick={close}>
            Cancel
          </button>
          <button className="primary" disabled={busy}>
            {busy ? 'Saving…' : title}
          </button>
        </footer>
      </form>
    </dialog>
  )
}
