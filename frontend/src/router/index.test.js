import { describe, it, expect, beforeEach, vi } from 'vitest'
import { ElMessage } from 'element-plus'

vi.mock('element-plus', () => ({
  ElMessage: {
    error: vi.fn(),
    success: vi.fn()
  }
}))

const routeGuardLogic = async (to, from, next) => {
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
      if (to.meta?.roles && !to.meta.roles.includes(user.role)) {
        ElMessage.error('权限不足')
        next('/')
      } else {
        next()
      }
    }
  }
}

describe('路由守卫逻辑', () => {
  const mockNext = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    mockNext.mockReset()
  })

  describe('访问登录页', () => {
    it('未登录时应允许访问登录页', async () => {
      await routeGuardLogic({ path: '/login', meta: {} }, {}, mockNext)
      expect(mockNext).toHaveBeenCalledWith()
    })

    it('已登录时应重定向到首页', async () => {
      localStorage.setItem('token', 'test-token')
      await routeGuardLogic({ path: '/login', meta: {} }, {}, mockNext)
      expect(mockNext).toHaveBeenCalledWith('/')
    })
  })

  describe('访问受保护页面', () => {
    it('未登录时应重定向到登录页', async () => {
      await routeGuardLogic({ path: '/dashboard', meta: {} }, {}, mockNext)
      expect(mockNext).toHaveBeenCalledWith('/login')
    })

    it('已登录且有权限时应允许访问', async () => {
      localStorage.setItem('token', 'test-token')
      localStorage.setItem('user', JSON.stringify({ role: 'admin' }))
      await routeGuardLogic({ path: '/admin/machines', meta: { roles: ['admin'] } }, {}, mockNext)
      expect(mockNext).toHaveBeenCalledWith()
    })

    it('已登录但无权限时应重定向到首页并提示', async () => {
      localStorage.setItem('token', 'test-token')
      localStorage.setItem('user', JSON.stringify({ role: 'guide' }))
      await routeGuardLogic({ path: '/admin/machines', meta: { roles: ['admin'] } }, {}, mockNext)
      expect(mockNext).toHaveBeenCalledWith('/')
      expect(ElMessage.error).toHaveBeenCalledWith('权限不足')
    })

    it('无角色限制的页面应允许所有已登录用户访问', async () => {
      localStorage.setItem('token', 'test-token')
      localStorage.setItem('user', JSON.stringify({ role: 'guide' }))
      await routeGuardLogic({ path: '/dashboard', meta: { title: '数据概览' } }, {}, mockNext)
      expect(mockNext).toHaveBeenCalledWith()
    })

    it('多角色权限时，任一角色匹配即可访问', async () => {
      localStorage.setItem('token', 'test-token')
      localStorage.setItem('user', JSON.stringify({ role: 'guide' }))
      await routeGuardLogic({ path: '/guide/appointments', meta: { roles: ['admin', 'guide'] } }, {}, mockNext)
      expect(mockNext).toHaveBeenCalledWith()
    })

    it('user 信息为空时，无角色限制的页面仍可访问', async () => {
      localStorage.setItem('token', 'test-token')
      await routeGuardLogic({ path: '/dashboard', meta: {} }, {}, mockNext)
      expect(mockNext).toHaveBeenCalledWith()
    })
  })
})
