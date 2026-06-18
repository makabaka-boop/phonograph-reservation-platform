import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createRouter, createMemoryHistory } from 'vue-router'

vi.mock('element-plus', () => ({
  ElMessage: {
    error: vi.fn()
  }
}))

import { ElMessage } from 'element-plus'

describe('路由守卫逻辑', () => {
  const routes = [
    { path: '/login', name: 'Login', component: { template: '<div>Login</div>' } },
    {
      path: '/',
      name: 'Layout',
      component: { template: '<div>Layout</div>' },
      redirect: '/dashboard',
      children: [
        { path: 'dashboard', name: 'Dashboard', component: { template: '<div>Dashboard</div>' }, meta: { title: '数据概览' } },
        { path: 'admin/machines', name: 'AdminMachines', component: { template: '<div>Machines</div>' }, meta: { title: '机器管理', roles: ['admin'] } },
        { path: 'guide/appointments', name: 'GuideAppointments', component: { template: '<div>Appointments</div>' }, meta: { title: '预约管理', roles: ['admin', 'guide'] } }
      ]
    }
  ]

  const createTestRouter = () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes
    })

    router.beforeEach((to, from, next) => {
      const token = localStorage.getItem('token')
      const userStr = localStorage.getItem('user')
      let user = {}
      try {
        user = userStr ? JSON.parse(userStr) : {}
      } catch (e) {
        user = {}
      }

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

    return router
  }

  let router

  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    router = createTestRouter()
  })

  describe('未登录用户', () => {
    it('访问登录页应该正常进入', async () => {
      await router.push('/login')
      expect(router.currentRoute.value.path).toBe('/login')
    })

    it('访问首页应该重定向到登录页', async () => {
      await router.push('/')
      expect(router.currentRoute.value.path).toBe('/login')
    })

    it('访问受保护页面应该重定向到登录页', async () => {
      await router.push('/dashboard')
      expect(router.currentRoute.value.path).toBe('/login')
    })

    it('访问管理员页面应该重定向到登录页', async () => {
      await router.push('/admin/machines')
      expect(router.currentRoute.value.path).toBe('/login')
    })
  })

  describe('已登录管理员', () => {
    beforeEach(() => {
      localStorage.setItem('token', 'admin-token')
      localStorage.setItem('user', JSON.stringify({ id: 1, username: 'admin', role: 'admin', name: '管理员' }))
    })

    it('访问登录页应该重定向到首页', async () => {
      await router.push('/login')
      expect(router.currentRoute.value.name).toBe('Dashboard')
    })

    it('访问数据概览应该正常进入', async () => {
      await router.push('/dashboard')
      expect(router.currentRoute.value.name).toBe('Dashboard')
    })

    it('访问管理员页面应该正常进入', async () => {
      await router.push('/admin/machines')
      expect(router.currentRoute.value.name).toBe('AdminMachines')
    })

    it('访问讲解员页面应该正常进入（管理员有所有权限）', async () => {
      await router.push('/guide/appointments')
      expect(router.currentRoute.value.name).toBe('GuideAppointments')
    })
  })

  describe('已登录讲解员', () => {
    beforeEach(() => {
      localStorage.setItem('token', 'guide-token')
      localStorage.setItem('user', JSON.stringify({ id: 2, username: 'guide', role: 'guide', name: '讲解员' }))
    })

    it('访问登录页应该重定向到首页', async () => {
      await router.push('/login')
      expect(router.currentRoute.value.name).toBe('Dashboard')
    })

    it('访问数据概览应该正常进入', async () => {
      await router.push('/dashboard')
      expect(router.currentRoute.value.name).toBe('Dashboard')
    })

    it('访问讲解员页面应该正常进入', async () => {
      await router.push('/guide/appointments')
      expect(router.currentRoute.value.name).toBe('GuideAppointments')
    })

    it('访问管理员页面应该被拒绝并重定向到首页', async () => {
      await router.push('/admin/machines')
      
      expect(router.currentRoute.value.name).toBe('Dashboard')
      expect(ElMessage.error).toHaveBeenCalledWith('权限不足')
    })
  })

  describe('用户信息为空对象', () => {
    beforeEach(() => {
      localStorage.setItem('token', 'some-token')
      localStorage.setItem('user', '{}')
    })

    it('访问无角色限制的页面应该正常进入', async () => {
      await router.push('/dashboard')
      expect(router.currentRoute.value.name).toBe('Dashboard')
    })

    it('访问有角色限制的页面应该被拒绝', async () => {
      await router.push('/admin/machines')
      
      expect(router.currentRoute.value.name).toBe('Dashboard')
      expect(ElMessage.error).toHaveBeenCalledWith('权限不足')
    })
  })

  describe('localStorage user 解析异常', () => {
    beforeEach(() => {
      localStorage.setItem('token', 'some-token')
      localStorage.setItem('user', 'invalid-json')
    })

    it('user 为无效 JSON 时解析失败，访问无权限页面正常', async () => {
      await router.push('/dashboard')
      expect(router.currentRoute.value.name).toBe('Dashboard')
    })

    it('user 为无效 JSON 时访问有权限页面被拒绝', async () => {
      await router.push('/admin/machines')
      
      expect(router.currentRoute.value.name).toBe('Dashboard')
      expect(ElMessage.error).toHaveBeenCalledWith('权限不足')
    })
  })

  describe('边界情况', () => {
    it('user 为 null 时正常处理', async () => {
      localStorage.setItem('token', 'some-token')
      localStorage.setItem('user', null)
      
      await router.push('/dashboard')
      expect(router.currentRoute.value.name).toBe('Dashboard')
    })

    it('token 为空字符串时视为未登录', async () => {
      localStorage.setItem('token', '')
      
      await router.push('/dashboard')
      expect(router.currentRoute.value.path).toBe('/login')
    })
  })
})
