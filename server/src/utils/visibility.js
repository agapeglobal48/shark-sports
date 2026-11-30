// Which products shoppers can see: published ones, plus scheduled ones whose time has come.
export const liveProductWhere = () => ({
  OR: [{ status: 'PUBLISHED' }, { status: 'SCHEDULED', publishAt: { lte: new Date() } }],
})

// Banners shown now: published and inside their optional start/end window.
export const liveBannerWhere = () => {
  const now = new Date()
  return {
    status: 'PUBLISHED',
    AND: [{ OR: [{ startsAt: null }, { startsAt: { lte: now } }] }, { OR: [{ endsAt: null }, { endsAt: { gt: now } }] }],
  }
}
