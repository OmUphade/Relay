export const categories = [
  'Camera',
  'Audio',
  'Lens',
  'Lighting',
  'Computer',
  'Accessory',
]
export const today = () => new Date().toISOString().slice(0, 10)

export function status(item, day = today()) {
  if (!item.loan) return 'Available'
  return item.loan.due < day ? 'Overdue' : 'Checked out'
}
