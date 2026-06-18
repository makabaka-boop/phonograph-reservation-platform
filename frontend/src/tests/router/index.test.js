import { describe, it, expect, beforeEach, vi } from 'vitest'
import { createRouter, createWebHistory } from 'vue-router'

vi.mock('element-plus', () => ({
  ElMessage: {
    error: vi.fn(),
    success: vi.fn(),
    warning: vi.fn()
  }
}))

describe('Router Navigation Guard', () => {
  let router
  let ElMessage

  const setupRouter = () => {
    const testRoutes = [
      {
        path: '/login',
        name: 'Login',
        component: { template: '<div>Login</div>' }
      },
      {
        path: '/',
        name: 'Layout',
        component: { template: '<div>Layout</div>' },
        redirect: '/dashboard',
        children: [
          {
            path: 'dashboard',
            name: 'Dashboard',
            component: { template: '<div>Dashboard</div>' },
            meta: { title: '数据概览' }
          },
          {
            path: 'admin/machines',
            name: 'AdminMachines',
            component: { template: '<div>Machines</div>' },
            meta: { title: '机器管理', roles: ['admin'] }
          },
          {
            path: 'guide/appointments',
            name: 'GuideAppointments',
            component: { template: '<div>Appointments</div>' },
            meta: { title: '预约管理', roles: ['admin', 'guide'] }
          },
          {
            path: 'repair/maintenance',
            name: 'RepairMaintenance',
            component: { template: '<div>Maintenance</div>' },
            meta: { title: '维护记录', roles: ['admin', 'repair'] }
          }
        ]
      }
    ]

    const testRouter = createRouter({
      history: createWebHistory(),
      routes: testRoutes
    })

    testRouter.beforeEach((to, from, next) => {
      const token = localStorage.getItem('token')
      const user = JSON.parse(localStorage.getItem('user') || '{}')

      if (to.path === '/login') {
        if (token) {
          next('/')
        } else {
          next()
        }
      } else {
        if (!token) {
          next('/login')
        } else {
          if (to.meta.roles && !to.meta.roles.includes(user.role)) {
            ElMessage.error('权限不足')
            next('/')
          } else {
            next()
          }
        }
      }
    })

    return testRouter
  }

  beforeEach(async () => {
    vi.clearAllMocks()
    localStorage.clear()
    ElMessage = (await import('element-plus')).ElMessage
    router = setupRouter()
  })

  describe('Authentication checks', () => {
    it('should redirect to login when accessing protected route without token', async () => {
      await router.push('/dashboard')

      expect(router.currentRoute.value.path).toBe('/login')
    })

    it('should allow access to login page without token', async () => {
      await router.push('/login')

      expect(router.currentRoute.value.path).toBe('/login')
    })

    it('should allow access to protected route with token', async () => {
      localStorage.setItem('token', 'test-token')
      localStorage.setItem('user', JSON.stringify({ role: 'admin' }))

      await router.push('/dashboard')

      expect(router.currentRoute.value.path).toBe('/dashboard')
    })

    it('should redirect to home when accessing login with token', async () => {
      localStorage.setItem('token', 'test-token')
      localStorage.setItem('user', JSON.stringify({ role: 'admin' }))

      await router.push('/login')

      expect(router.currentRoute.value.path).not.toBe('/login')
    })
  })

  describe('Role-based authorization', () => {
    beforeEach(() => {
      localStorage.setItem('token', 'test-token')
    })

    it('should allow admin to access admin-only route', async () => {
      localStorage.setItem('user', JSON.stringify({ role: 'admin' }))

      await router.push('/admin/machines')

      expect(router.currentRoute.value.path).toBe('/admin/machines')
    })

    it('should deny guide access to admin-only route', async () => {
      localStorage.setItem('user', JSON.stringify({ role: 'guide' }))

      await router.push('/admin/machines')

      expect(router.currentRoute.value.path).toBe('/dashboard')
      expect(ElMessage.error).toHaveBeenCalledWith('权限不足')
    })

    it('should allow guide to access guide route', async () => {
      localStorage.setItem('user', JSON.stringify({ role: 'guide' }))

      await router.push('/guide/appointments')

      expect(router.currentRoute.value.path).toBe('/guide/appointments')
    })

    it('should allow admin to access guide route', async () => {
      localStorage.setItem('user', JSON.stringify({ role: 'admin' }))

      await router.push('/guide/appointments')

      expect(router.currentRoute.value.path).toBe('/guide/appointments')
    })

    it('should deny repair access to guide route', async () => {
      localStorage.setItem('user', JSON.stringify({ role: 'repair' }))

      await router.push('/guide/appointments')

      expect(router.currentRoute.value.path).toBe('/dashboard')
      expect(ElMessage.error).toHaveBeenCalledWith('权限不足')
    })

    it('should allow repair to access repair route', async () => {
      localStorage.setItem('user', JSON.stringify({ role: 'repair' }))

      await router.push('/repair/maintenance')

      expect(router.currentRoute.value.path).toBe('/repair/maintenance')
    })

    it('should allow access to routes without roles meta for any authenticated user', async () => {
      localStorage.setItem('user', JSON.stringify({ role: 'guide' }))

      await router.push('/dashboard')

      expect(router.currentRoute.value.path).toBe('/dashboard')
    })
  })

  describe('Edge cases', () => {
    it('should deny access when user has no role', async () => {
      localStorage.setItem('token', 'test-token')

      await router.push('/admin/machines')

      expect(router.currentRoute.value.path).toBe('/dashboard')
      expect(ElMessage.error).toHaveBeenCalledWith('权限不足')
    })

    it('should deny access when role does not match any in roles array', async () => {
      localStorage.setItem('token', 'test-token')
      localStorage.setItem('user', JSON.stringify({ role: 'unknown' }))

      await router.push('/admin/machines')

      expect(router.currentRoute.value.path).toBe('/dashboard')
      expect(ElMessage.error).toHaveBeenCalledWith('权限不足')
    })
  })
})
