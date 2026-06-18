import { describe, it, expect, vi, beforeEach } from 'vitest'

const { mockPush, mockElMessageError } = vi.hoisted(() => ({
  mockPush: vi.fn(),
  mockElMessageError: vi.fn()
}))

vi.mock('element-plus', () => ({
  ElMessage: {
    error: mockElMessageError
  }
}))

vi.mock('vue-router', () => ({
  createRouter: vi.fn(({ routes, history }) => ({
    routes,
    history,
    push: mockPush,
    beforeEach: vi.fn()
  })),
  createWebHistory: vi.fn(() => 'webHistory')
}))

vi.mock('../../src/views/Login.vue', () => ({ default: { template: '<div>Login</div>' } }))
vi.mock('../../src/views/Layout.vue', () => ({ default: { template: '<div>Layout</div>' } }))
vi.mock('../../src/views/Dashboard.vue', () => ({ default: { template: '<div>Dashboard</div>' } }))
vi.mock('../../src/views/admin/Machines.vue', () => ({ default: { template: '<div>Machines</div>' } }))
vi.mock('../../src/views/admin/TimeSlots.vue', () => ({ default: { template: '<div>TimeSlots</div>' } }))
vi.mock('../../src/views/admin/Rules.vue', () => ({ default: { template: '<div>Rules</div>' } }))
vi.mock('../../src/views/guide/Appointments.vue', () => ({ default: { template: '<div>Appointments</div>' } }))
vi.mock('../../src/views/guide/Feedback.vue', () => ({ default: { template: '<div>Feedback</div>' } }))
vi.mock('../../src/views/repair/Maintenance.vue', () => ({ default: { template: '<div>Maintenance</div>' } }))
vi.mock('../../src/views/repair/Records.vue', () => ({ default: { template: '<div>Records</div>' } }))

describe('router', () => {
  let router
  let beforeEachGuard

  beforeEach(async () => {
    vi.clearAllMocks()
    localStorage.clear()
    localStorage.getItem.mockImplementation(() => null)
    localStorage.setItem.mockImplementation(() => {})

    const mod = await import('../../src/router/index')
    router = mod.default

    const { createRouter } = await import('vue-router')
    const createRouterCall = createRouter.mock.results[createRouter.mock.results.length - 1]
    if (createRouterCall) {
      beforeEachGuard = router.beforeEach.mock.calls[0]?.[0]
    }
  })

  it('defines correct routes', () => {
    expect(router.routes).toBeDefined()
    expect(router.routes.length).toBe(2)

    const loginRoute = router.routes.find(r => r.path === '/login')
    expect(loginRoute).toBeDefined()
    expect(loginRoute.name).toBe('Login')

    const layoutRoute = router.routes.find(r => r.path === '/')
    expect(layoutRoute).toBeDefined()
    expect(layoutRoute.name).toBe('Layout')
    expect(layoutRoute.redirect).toBe('/dashboard')
    expect(layoutRoute.children.length).toBe(8)
  })

  it('redirects to /dashboard from /', () => {
    const layoutRoute = router.routes.find(r => r.path === '/')
    expect(layoutRoute.redirect).toBe('/dashboard')
  })

  it('beforeEach guard redirects to /login when no token', async () => {
    localStorage.getItem.mockImplementation((key) => {
      if (key === 'token') return null
      if (key === 'user') return null
      return null
    })

    const next = vi.fn()
    const to = { path: '/dashboard', meta: {} }
    const from = {}

    beforeEachGuard(to, from, next)

    expect(next).toHaveBeenCalledWith('/login')
  })

  it('beforeEach guard allows access to /login without token', async () => {
    localStorage.getItem.mockImplementation(() => null)

    const next = vi.fn()
    const to = { path: '/login', meta: {} }
    const from = {}

    beforeEachGuard(to, from, next)

    expect(next).toHaveBeenCalledWith()
  })

  it('beforeEach guard redirects to / when token exists and accessing /login', async () => {
    localStorage.getItem.mockImplementation((key) => {
      if (key === 'token') return 'valid-token'
      if (key === 'user') return JSON.stringify({ role: 'admin' })
      return null
    })

    const next = vi.fn()
    const to = { path: '/login', meta: {} }
    const from = {}

    beforeEachGuard(to, from, next)

    expect(next).toHaveBeenCalledWith('/')
  })

  it('beforeEach guard redirects to / when user lacks required role', async () => {
    localStorage.getItem.mockImplementation((key) => {
      if (key === 'token') return 'valid-token'
      if (key === 'user') return JSON.stringify({ role: 'guide' })
      return null
    })

    const next = vi.fn()
    const to = { path: '/admin/machines', meta: { roles: ['admin'] } }
    const from = {}

    beforeEachGuard(to, from, next)

    expect(mockElMessageError).toHaveBeenCalledWith('权限不足')
    expect(next).toHaveBeenCalledWith('/')
  })

  it('beforeEach guard allows access when user has required role', async () => {
    localStorage.getItem.mockImplementation((key) => {
      if (key === 'token') return 'valid-token'
      if (key === 'user') return JSON.stringify({ role: 'admin' })
      return null
    })

    const next = vi.fn()
    const to = { path: '/admin/machines', meta: { roles: ['admin'] } }
    const from = {}

    beforeEachGuard(to, from, next)

    expect(next).toHaveBeenCalledWith()
  })
})
