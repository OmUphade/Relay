import React from 'react'
import {
  Camera,
  MicVocal,
  Aperture,
  Lightbulb,
  Laptop,
  SlidersHorizontal,
  ArrowUpRight,
  CornerDownLeft,
  ScanLine,
} from 'lucide-react'
import { status } from '../shared.js'

const icons = {
  Camera,
  Audio: MicVocal,
  Lens: Aperture,
  Lighting: Lightbulb,
  Computer: Laptop,
  Accessory: ScanLine,
}
export function Asset({ item }) {
  const Icon = icons[item.category] || SlidersHorizontal
  return (
    <div className="asset">
      <Icon size={25} strokeWidth={1.55} aria-hidden="true" />
      <div>
        <strong>{item.name}</strong>
        <small>{item.tag}</small>
      </div>
    </div>
  )
}
export function date(value) {
  return new Date(value).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  })
}
export function Inventory({ rows, edit, day }) {
  return (
    <table>
      <thead>
        <tr>
          {[
            'Equipment',
            'Category',
            'Status',
            'Borrower',
            'Due date',
            'Action',
          ].map((h) => (
            <th key={h} scope="col">
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((item) => {
          const state = status(item, day)
          const name = item.loan?.borrower
          return (
            <tr key={item._id}>
              <td>
                <Asset item={item} />
              </td>
              <td className="category">{item.category}</td>
              <td>
                <span className={'state ' + state.split(' ')[0]}>{state}</span>
              </td>
              <td className="person">
                {name ? (
                  <span>
                    <b>
                      {name
                        .split(/\s+/)
                        .slice(0, 2)
                        .map((w) => w[0])
                        .join('')
                        .toUpperCase()}
                    </b>
                    {name}
                  </span>
                ) : (
                  '—'
                )}
              </td>
              <td className={state === 'Overdue' ? 'late' : ''}>
                {name ? date(item.loan.due) : '—'}
              </td>
              <td>
                <button
                  aria-label={
                    name ? 'Return ' + item.name : 'Check out ' + item.name
                  }
                  onClick={() => edit(item)}
                >
                  {name ? (
                    <>
                      Return <CornerDownLeft aria-hidden="true" />
                    </>
                  ) : (
                    <>
                      Check out <ArrowUpRight aria-hidden="true" />
                    </>
                  )}
                </button>
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}
export function Activity({ events }) {
  return (
    <ol>
      {events.map(({ item, action, at, borrower, due }, i) => (
        <li key={item._id + '-' + action + '-' + at + '-' + i}>
          <Asset item={item} />
          <div>
            {action}
            {borrower && ' · ' + borrower}
            {due && <small>Due {date(due)}</small>}
          </div>
          <time>
            {date(at)} · {at.slice(11, 16)} UTC
          </time>
        </li>
      ))}
    </ol>
  )
}
