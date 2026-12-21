import React, { useState, useEffect, useMemo } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Plus,
  Search,
  RefreshCw,
  CalendarDays,
  ChevronDown,
} from 'lucide-react'
import { categories, today, status } from '../shared.js'
import { Inventory, Activity, date } from './Inventory.jsx'
import Editor from './Editor.jsx'
import { request } from './api.js'
import './style.css'

function App() {
  const [items, setItems] = useState([])
  const [history, setHistory] = useState(false)
  const [editing, edit] = useState(undefined)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [day, setDay] = useState(today)
  const [query, search] = useState('')
  const [category, select] = useState('')
  const [filter, setFilter] = useState('All items')
  const [notice, setNotice] = useState('')
  async function load() {
    setLoading(true)
    setError('')
    try {
      setItems(await request())
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => {
    load()
    const timer = setInterval(() => setDay(today()), 30000)
    return () => clearInterval(timer)
  }, [])
  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(''), 3200)
    return () => clearTimeout(timer)
  }, [notice])
  function reset() {
    search('')
    select('')
    setFilter('All items')
  }
  function save(item) {
    setItems((old) => [item, ...old.filter((i) => i._id !== item._id)])
    setNotice(item.name + ' · ' + item.history.at(-1).action)
    if (!editing) reset()
    edit(undefined)
  }
  const normalizedQuery = query.trim().toLowerCase()
  const { found, events } = useMemo(() => {
    const matches = (item, borrower) =>
      [item.tag, item.name, borrower || ''].some((value) =>
        value.toLowerCase().includes(normalizedQuery),
      )
    const subset = items.filter((i) => !category || i.category === category)
    return {
      found: subset.filter((i) => matches(i, i.loan?.borrower)),
      events: history
        ? subset
            .flatMap((item) =>
              item.history
                .filter((e) => matches(item, e.borrower))
                .map((e) => ({ ...e, item })),
            )
            .sort((a, b) => b.at.localeCompare(a.at))
        : [],
    }
  }, [items, category, normalizedQuery, history])
  const byStatus = (key) =>
    found.filter((i) => key === 'All items' || status(i, day) === key)
  const rows = byStatus(filter)
  const count = history ? events.length : rows.length
  return (
    <>
      <div className="bar">
        <header className="wrap">
          <div className="brand">Relay</div>
          <nav>
            {['Inventory', 'Activity'].map((tab, i) => (
              <button
                key={tab}
                aria-pressed={history === !!i}
                onClick={() => {
                  setHistory(!!i)
                  reset()
                }}
              >
                {tab}
              </button>
            ))}
          </nav>
          <span className="date">
            <CalendarDays />
            {date(day)} UTC
          </span>
          <button
            title="Refresh inventory"
            aria-label="Refresh inventory"
            disabled={loading}
            onClick={load}
          >
            <RefreshCw />
          </button>
        </header>
      </div>
      <main className="wrap">
        <header className="heading">
          <div>
            <h1>{history ? 'Activity log' : 'Equipment desk'}</h1>
            <p>
              {history
                ? 'Review additions, checkouts and returns.'
                : 'Track shared gear, borrowers and due dates.'}
            </p>
          </div>
          {!history && (
            <button
              className="primary"
              disabled={loading || !!error}
              onClick={() => edit(null)}
            >
              <Plus />
              Add equipment
            </button>
          )}
        </header>
        <section className="tools">
          {!history && (
            <div className="tabs">
              {['All items', 'Available', 'Checked out', 'Overdue'].map(
                (key) => (
                  <button
                    key={key}
                    aria-pressed={filter === key}
                    onClick={() => setFilter(key)}
                  >
                    {key}
                    <span>{byStatus(key).length}</span>
                  </button>
                ),
              )}
            </div>
          )}
          <div className="controls">
            <label>
              <Search />
              <input
                aria-label="Search equipment, ID or borrower"
                type="search"
                placeholder="Gear, ID or name"
                value={query}
                onChange={(e) => search(e.target.value)}
              />
            </label>
            <label>
              <select
                aria-label="Category filter"
                value={category}
                onChange={(e) => select(e.target.value)}
              >
                <option value="">All categories</option>
                {categories.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
              <ChevronDown />
            </label>
          </div>
        </section>
        {loading ? (
          <p>Loading inventory…</p>
        ) : error ? (
          <p role="alert">
            {error} <button onClick={load}>Retry</button>
          </p>
        ) : !count ? (
          <div className="empty">
            {items.length ? (
              <>
                <p>No matches found.</p>
                <button onClick={reset}>Clear filters</button>
              </>
            ) : (
              <p>Add your first item to start tracking equipment.</p>
            )}
          </div>
        ) : history ? (
          <Activity events={events} />
        ) : (
          <Inventory rows={rows} edit={edit} day={day} />
        )}
      </main>
      {editing !== undefined && (
        <Editor item={editing} close={() => edit(undefined)} save={save} />
      )}
      {notice && (
        <div className="notice" role="status">
          {notice}
        </div>
      )}
    </>
  )
}
createRoot(document.getElementById('root')).render(<App />)
