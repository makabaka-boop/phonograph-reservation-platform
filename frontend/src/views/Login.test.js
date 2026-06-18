import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import Login from '../views/Login.vue'
import request from '../utils/request'

vi.mock('../utils/request', () => ({
  default: {
    post: vi.fn()
  }
}))

vi.mock('element-plus', () => ({
  ElMessage: {
    success: vi.fn(),
    error: vi.fn()
  }
}))

const routes = [
  { path: '/login', name: 'Login', component: Login },
  { path: '/', name: 'Home', component: { template: '<div>Home</div>' } }
]

describe('Login 组件', () => {
  let router
  let wrapper

  const mountComponent = () => {
    router = createRouter({
      history: createMemoryHistory(),
      routes
    })
    return mount(Login, {
      global: {
        plugins: [router]
      }
    })
  }

  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
  })

  describe('渲染测试', () => {
    beforeEach(() => {
      wrapper = mountComponent()
    })

    it('应该渲染登录标题', () => {
      expect(wrapper.find('.login-title').exists()).toBe(true)
      expect(wrapper.find('.login-title').text()).toContain('留声机体验预约平台')
    })

    it('应该渲染用户名和密码输入框', () => {
      const inputs = wrapper.findAll('input')
      expect(inputs.length).toBeGreaterThanOrEqual(2)
    })

    it('应该渲染登录按钮', () => {
      expect(wrapper.find('button').exists()).toBe(true)
    })

    it('应该显示默认账号信息', () => {
      expect(wrapper.text()).toContain('管理员: admin / admin123')
      expect(wrapper.text()).toContain('讲解员: guide / guide123')
      expect(wrapper.text()).toContain('修护员: repair / repair123')
    })
  })

  describe('表单数据绑定', () => {
    beforeEach(() => {
      wrapper = mountComponent()
    })

    it('用户名输入应该绑定到 form.username', async () => {
      const inputs = wrapper.findAll('input')
      const usernameInput = inputs[0]
      
      await usernameInput.setValue('testuser')
      
      expect(wrapper.vm.form.username).toBe('testuser')
    })

    it('密码输入应该绑定到 form.password', async () => {
      const inputs = wrapper.findAll('input')
      const passwordInput = inputs[1]
      
      await passwordInput.setValue('testpass')
      
      expect(wrapper.vm.form.password).toBe('testpass')
    })
  })

  describe('登录功能', () => {
    beforeEach(() => {
      wrapper = mountComponent()
    })

    it('登录成功时应该保存 token 和用户信息', async () => {
      const mockResponse = {
        token: 'test-token-123',
        user: { id: 1, username: 'admin', role: 'admin', name: '管理员' }
      }
      request.post.mockResolvedValue(mockResponse)
      
      wrapper.vm.form.username = 'admin'
      wrapper.vm.form.password = 'admin123'
      await wrapper.vm.handleLogin()
      
      expect(localStorage.getItem('token')).toBe('test-token-123')
      expect(localStorage.getItem('user')).toBe(JSON.stringify(mockResponse.user))
    })

    it('登录成功时应该显示成功消息', async () => {
      const { ElMessage } = await import('element-plus')
      request.post.mockResolvedValue({
        token: 'test-token',
        user: { id: 1, username: 'admin', role: 'admin', name: '管理员' }
      })
      
      await wrapper.vm.handleLogin()
      
      expect(ElMessage.success).toHaveBeenCalledWith('登录成功')
    })

    it('登录成功时应该跳转到首页', async () => {
      request.post.mockResolvedValue({
        token: 'test-token',
        user: { id: 1, username: 'admin', role: 'admin', name: '管理员' }
      })
      
      await wrapper.vm.handleLogin()
      
      expect(router.currentRoute.value.path).toBe('/')
    })

    it('登录失败时不保存 token', async () => {
      request.post.mockRejectedValue(new Error('登录失败'))
      
      try {
        await wrapper.vm.handleLogin()
      } catch (e) {
        // expected
      }
      
      expect(localStorage.getItem('token')).toBeNull()
    })

    it('登录失败时 loading 应该重置为 false', async () => {
      request.post.mockRejectedValue(new Error('登录失败'))
      
      try {
        await wrapper.vm.handleLogin()
      } catch (e) {
        // expected
      }
      
      expect(wrapper.vm.loading).toBe(false)
    })

    it('登录成功后 loading 应该重置为 false', async () => {
      request.post.mockResolvedValue({
        token: 'test-token',
        user: { id: 1, username: 'admin', role: 'admin', name: '管理员' }
      })
      
      await wrapper.vm.handleLogin()
      
      expect(wrapper.vm.loading).toBe(false)
    })

    it('应该调用正确的 API 接口', async () => {
      request.post.mockResolvedValue({
        token: 'test-token',
        user: { id: 1, username: 'admin', role: 'admin', name: '管理员' }
      })
      
      wrapper.vm.form.username = 'admin'
      wrapper.vm.form.password = 'admin123'
      await wrapper.vm.handleLogin()
      
      expect(request.post).toHaveBeenCalledWith('/auth/login', {
        username: 'admin',
        password: 'admin123'
      })
    })
  })

  describe('初始状态', () => {
    beforeEach(() => {
      wrapper = mountComponent()
    })

    it('用户名初始值应为空字符串', () => {
      expect(wrapper.vm.form.username).toBe('')
    })

    it('密码初始值应为空字符串', () => {
      expect(wrapper.vm.form.password).toBe('')
    })

    it('loading 初始值应为 false', () => {
      expect(wrapper.vm.loading).toBe(false)
    })
  })

  describe('异常场景', () => {
    beforeEach(() => {
      wrapper = mountComponent()
    })

    it('网络错误时应该正确处理', async () => {
      request.post.mockRejectedValue(new Error('Network Error'))
      
      try {
        await wrapper.vm.handleLogin()
      } catch (e) {
        expect(e.message).toBe('Network Error')
      }
      
      expect(wrapper.vm.loading).toBe(false)
    })

    it('服务端返回错误时应该正确处理', async () => {
      const error = new Error('用户名或密码错误')
      error.response = { status: 401, data: { error: '用户名或密码错误' } }
      request.post.mockRejectedValue(error)
      
      try {
        await wrapper.vm.handleLogin()
      } catch (e) {
        // expected
      }
      
      expect(wrapper.vm.loading).toBe(false)
    })
  })
})
