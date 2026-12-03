// "Piece of the week": the owner picks products (Admin → New & Best); one is shown per week, in order.
// Weeks change every Monday (UTC). 1 Jan 1970 was a Thursday, so +3 days lines weeks up on Monday.
export const weekNumber = (now = Date.now()) => Math.floor((now / 86400000 + 3) / 7)

export function pieceOfTheWeek(products, weekly, offset = 0) {
  const ids = ((weekly && weekly.ids) || []).map(Number)
  const list = ids.map(id => products.find(p => Number(p.id) === id)).filter(p => p && p.image)
  if (!list.length) return null
  return list[(weekNumber() + offset) % list.length]
}
