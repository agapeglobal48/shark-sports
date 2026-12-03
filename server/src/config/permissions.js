// Staff permissions. A staff role (StaffRole in the database) holds a list of these.
// '*' means every permission (the Super admin role).

export const PERMISSIONS = {
  'dashboard.view': 'See the admin dashboard',
  'products.view': 'See products in the admin',
  'products.edit': 'Create, edit, publish and delete products',
  'catalog.edit': 'Edit categories, brands, sports, ranges and collections',
  'inventory.edit': 'Change stock levels',
  'orders.view': 'See orders',
  'orders.manage': 'Update order status',
  'content.edit': 'Edit homepage banners, pages and menus',
  'audit.view': 'See the audit log',
  'customers.view': 'See customers and their orders',
  'customers.manage': 'Suspend customers and add notes',
  'support.manage': 'Read and answer contact form messages',
  'returns.manage': 'Handle returns and exchanges',
  'refunds.issue': 'Issue refunds',
  'shipping.edit': 'Edit delivery methods and prices',
  'promotions.edit': 'Create and edit discount codes',
  'reports.view': 'See reports and export data',
  'b2b.manage': 'Approve organisations and handle bulk requests',
  'quotes.manage': 'Create, issue and convert quotes',
  'kit.review': 'Review Kit Builder requests and approve artwork',
  'kit.templates': 'Turn Kit Builder sports, items and designs on or off',
  'staff.manage': 'Invite staff, change their roles and suspend them',
  'settings.manage': 'Change store, tax and security settings, email templates and see integrations',
}

export const ALL = '*'

/** Union of the permissions of a user's staff roles. */
export function permissionsOf(user) {
  if (!user || user.role !== 'ADMIN' || user.isActive === false) return []
  const set = new Set((user.staffRoles ?? []).flatMap((r) => r.permissions))
  return set.has(ALL) ? [ALL] : [...set]
}

export function can(user, permission) {
  const perms = user?.permissions ?? permissionsOf(user)
  return perms.includes(ALL) || perms.includes(permission)
}

/** True if `actor` may hand out every permission in `list` (prevents privilege escalation). */
export function canGrant(actor, list) {
  return list.every((p) => can(actor, p))
}
