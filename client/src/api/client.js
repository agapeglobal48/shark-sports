import axios from 'axios'
import { API_URL } from '../config.js'

export const http = axios.create({
  baseURL: API_URL,
  withCredentials: true, // send the login cookie
})

// Turn API errors into { status, message, errors } so pages can show them easily.
http.interceptors.response.use(
  (res) => res,
  (err) => {
    const data = err.response?.data
    return Promise.reject({
      status: err.response?.status ?? 0,
      message: data?.message || (err.response ? 'Something went wrong' : 'Cannot reach the server'),
      errors: data?.errors ?? {},
    })
  },
)

const get = (url, params) => http.get(url, { params }).then((r) => r.data)
const post = (url, body) => http.post(url, body).then((r) => r.data)
const patch = (url, body) => http.patch(url, body).then((r) => r.data)
const del = (url) => http.delete(url).then((r) => r.data)
const put = (url, body) => http.put(url, body).then((r) => r.data)

// Plain helpers for the account, business portal, Kit Builder and admin pages.
export const call = { get, post, patch, put, del }

// Admin-only calls (the server rejects them for anyone else).
export const adminApi = {
  stats: () => get('/admin/stats'),
  orders: (params) => get('/admin/orders', params),
  order: (id) => get(`/admin/orders/${id}`).then((d) => d.order),
  updateOrder: (id, body) => patch(`/admin/orders/${id}`, body),
  products: (params) => get('/products', { status: 'all', ...params }),
  product: (id) => get(`/products/${id}`).then((d) => d.product),
  createProduct: (body) => post('/products', body).then((d) => d.product),
  updateProduct: (id, body) => patch(`/products/${id}`, body).then((d) => d.product),
  deleteProduct: (id) => del(`/products/${id}`),

  addColor: (productId, body) => post(`/products/${productId}/colors`, body).then((d) => d.color),
  updateColor: (id, body) => patch(`/colors/${id}`, body).then((d) => d.color),
  deleteColor: (id) => del(`/colors/${id}`),

  addVariant: (colorId, body) => post(`/colors/${colorId}/variants`, body).then((d) => d.variant),
  updateVariant: (id, body) => patch(`/variants/${id}`, body).then((d) => d.variant),
  deleteVariant: (id) => del(`/variants/${id}`),

  uploadMedia: (productId, files, { colorId, onProgress } = {}) => {
    const form = new FormData()
    for (const f of files) form.append('files', f)
    if (colorId) form.append('colorId', colorId)
    return http
      .post(`/products/${productId}/media`, form, {
        onUploadProgress: (e) => onProgress?.(e.total ? e.loaded / e.total : 0),
      })
      .then((r) => r.data.media)
  },
  updateMedia: (id, body) => patch(`/media/${id}`, body).then((d) => d.media),
  deleteMedia: (id) => del(`/media/${id}`),

  createCategory: (body) => post('/categories', body).then((d) => d.category),
  updateCategory: (id, body) => patch(`/categories/${id}`, body).then((d) => d.category),
  deleteCategory: (id) => del(`/categories/${id}`),
  createBrand: (body) => post('/brands', body).then((d) => d.brand),
  updateBrand: (id, body) => patch(`/brands/${id}`, body).then((d) => d.brand),
  deleteBrand: (id) => del(`/brands/${id}`),

  // Sports, ranges and collections share one shape: adminApi.taxonomy('sports').list() etc.
  taxonomy: (kind) => ({
    list: () => get(`/${kind}`, { all: '1' }).then((d) => d[kind]),
    create: (body) => post(`/${kind}`, body),
    update: (id, body) => patch(`/${kind}/${id}`, body),
    remove: (id) => del(`/${kind}/${id}`),
  }),

  // Staff, roles and audit log
  staff: () => get('/admin/staff'),
  inviteStaff: (body) => post('/admin/staff/invite', body),
  updateStaff: (id, body) => patch(`/admin/staff/${id}`, body).then((d) => d.staff),
  resendInvite: (id) => post(`/admin/staff/${id}/resend-invite`),
  roles: () => get('/admin/roles'),
  createRole: (body) => post('/admin/roles', body).then((d) => d.role),
  updateRole: (id, body) => patch(`/admin/roles/${id}`, body).then((d) => d.role),
  deleteRole: (id) => del(`/admin/roles/${id}`),
  audit: (params) => get('/admin/audit', params),

  // Content (CMS): kind is 'banners' | 'pages' | 'links'
  content: (kind) => ({
    list: () => get(`/admin/content/${kind}`),
    create: (body) => post(`/admin/content/${kind}`, body),
    update: (id, body) => patch(`/admin/content/${kind}/${id}`, body),
    remove: (id) => del(`/admin/content/${kind}/${id}`),
  }),
  // The homepage video: upload a new one, or delete it to go back to the original.
  homeVideo: {
    get: () => get('/admin/content/home-video').then((d) => d.video),
    upload: (file, onProgress) => {
      const form = new FormData()
      form.append('file', file)
      return http
        .post('/admin/content/home-video', form, { onUploadProgress: (e) => onProgress?.(e.total ? e.loaded / e.total : 0) })
        .then((r) => r.data.video)
    },
    remove: () => del('/admin/content/home-video'),
  },
}

export const api = {
  // Catalogue
  categories: () => get('/categories').then((d) => d.categories),
  brands: () => get('/brands').then((d) => d.brands),
  products: (params) => get('/products', params),
  product: (slug) => get(`/products/${encodeURIComponent(slug)}`).then((d) => d.product),
  related: (slug) => get(`/products/${encodeURIComponent(slug)}/related`).then((d) => d.products),
  sports: () => get('/sports').then((d) => d.sports),
  ranges: () => get('/ranges').then((d) => d.ranges),
  collections: () => get('/collections').then((d) => d.collections),

  // Content managed in the admin
  site: () => get('/cms/site'),
  page: (slug) => get(`/cms/pages/${encodeURIComponent(slug)}`).then((d) => d.page),

  // Checkout & orders
  checkoutConfig: () => get('/checkout/config'),
  bagQuote: (body) => post('/checkout/quote', body),
  startCheckout: (items, options = {}) => post('/checkout', { items, ...options }), // → { url, orderNumber }
  checkoutSession: (sessionId) => get(`/checkout/session/${encodeURIComponent(sessionId)}`).then((d) => d.order),
  myOrders: () => get('/orders/mine').then((d) => d.orders),

  // Auth
  me: () => get('/auth/me').then((d) => d.user),
  // Returns { user } or, with two-step login on, { mfaRequired, mfaTicket }.
  login: (body) => post('/auth/login', body),
  loginMfa: (ticket, code) => post('/auth/mfa', { ticket, code }),
  mfaSetup: () => post('/auth/mfa/setup'),
  mfaEnable: (code) => post('/auth/mfa/enable', { code }),
  mfaDisable: (password, code) => post('/auth/mfa/disable', { password, code }),
  register: (body) => post('/auth/register', body).then((d) => d.user),
  logout: () => post('/auth/logout'),
  forgotPassword: (email) => post('/auth/forgot-password', { email }),
  resetPassword: (token, password) => post('/auth/reset-password', { token, password }),
  verifyEmail: (token) => post('/auth/verify-email', { token }),
  resendVerification: () => post('/auth/resend-verification'),
  updatePreferences: (body) => patch('/auth/preferences', body),
}
