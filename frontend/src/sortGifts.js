function sortByManualOrder(items) {
  return [...items].sort((a, b) => {
    if (a.sort_order == null && b.sort_order != null) return 1
    if (b.sort_order == null && a.sort_order != null) return -1
    if (a.sort_order != null && b.sort_order != null && a.sort_order !== b.sort_order) {
      return a.sort_order - b.sort_order
    }

    const titleCompare = a.title.localeCompare(b.title)
    if (titleCompare !== 0) return titleCompare
    return (a.price ?? 0) - (b.price ?? 0)
  })
}

export function sortGifts(items) {
  return sortByManualOrder(items)
}

export function sortGiftsByRating(items) {
  const groups = new Map()
  for (const gift of items) {
    const key = gift.rating == null ? 'unrated' : gift.rating
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(gift)
  }

  const result = []
  for (const rating of [5, 4, 3, 2, 1]) {
    if (groups.has(rating)) result.push(...sortByManualOrder(groups.get(rating)))
  }
  if (groups.has('unrated')) result.push(...sortByManualOrder(groups.get('unrated')))
  return result
}

export function sortGiftsByPrice(items) {
  return [...items].sort((a, b) => {
    if (a.price == null) return 1
    if (b.price == null) return -1
    return a.price - b.price
  })
}
