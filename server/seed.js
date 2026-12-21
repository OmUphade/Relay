import { ObjectId } from 'mongodb'
import { connect } from './db.js'

const sample = [
  ['Sony α7 IV', 'Camera', 'CAM-001', 'Aarav Mehta', 3],
  ['RØDE Wireless GO II', 'Audio', 'AUD-002'],
  ['Canon RF 24–70mm', 'Lens', 'LEN-003', 'Maya Shah', -2],
  ['Aputure 120d II', 'Lighting', 'LGT-004'],
  ['MacBook Pro 14″', 'Computer', 'MAC-005', 'Kabir Rao', 1],
  ['DJI RS 3 Pro', 'Accessory', 'ACC-006'],
  ['Sony FX3', 'Camera', 'CAM-007', 'Zoya Khan', 5],
  ['Zoom H6', 'Audio', 'AUD-008'],
  ['Sigma 35mm Art', 'Lens', 'LEN-009'],
  ['Godox SL60W', 'Lighting', 'LGT-010', 'Neil Das', -1],
  ['Canon EOS R6', 'Camera', 'CAM-011'],
  ['Shure SM7B', 'Audio', 'AUD-012'],
]
const day = (offset) => new Date(Date.now() + offset * 86400000)
const db = await connect()
try {
  for (const [name, category, tag, borrower, offset] of sample.reverse()) {
    const history = [{ action: 'Added', at: day(-20) }]
    const loan = borrower
      ? {
          id: new ObjectId(),
          borrower,
          due: day(offset).toISOString().slice(0, 10),
          at: day(-4),
        }
      : null
    if (loan) history.push({ action: 'Checked out', ...loan })
    await db.items.updateOne(
      { tag },
      { $setOnInsert: { name, category, loan, history } },
      { upsert: true },
    )
  }
  console.log('Demo inventory ready. Existing entries left intact.')
} finally {
  await db.close()
}
