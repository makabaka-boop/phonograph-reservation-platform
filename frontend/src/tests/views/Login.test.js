import { describe, it, expect, beforeEach, vi } from 'vitest'
import { defineComponent } from 'vue'
import { mount } from '@vue/test-utils'
import { createRouter, createWebHistory } from 'vue-router'
import Login from '../../views/Login.vue'

vi.mock('../../utils/request', () => ({
  default: {
    post: vi.fn()
  }
}))

vi.mock('element-plus', () => ({
  ElMessage: {
    success: vi.fn(),
    error: vi.fn(),
    warning: vi.fn()
  }
}))

const MockElForm = defineComponent({
  props: ['model', 'labelWidth'],
  template: '<form class="el-form"><slot></slot></form>',
  methods: {
    validate: vi.fn().mockResolvedValue(true)
  }
})

const MockElFormItem = defineComponent({
  props: ['label', 'prop', 'rules'],
  template: '<div class="el-form-item"><slot></slot></div>'
})

const MockElInput = defineComponent({
  props: ['modelValue', 'placeholder', 'type'],
  emits: ['update:modelValue', 'keyup'],
  template: '<input />'
})

const MockElButton = defineComponent({
  props: ['type', 'loading'],
  template: '<button><slot></slot></button>'
})

describe('Login.vue', () => {
  let wrapper
  let router
  let request
  let ElMessage

  const setupTest = async () => {
    router = createRouter({
      history: createWebHistory(),
      routes: [
        { path: '/login', name: 'Login', component: Login },
        { path: '/', name: 'Home', component: { template: '<div>Home</div>' } }
      ]
    })

    request = (await import('../../utils/request')).default
    ElMessage = (await import('element-plus')).ElMessage

    wrapper = mount(Login, {
      global: {
        plugins: [router],
        stubs: {
          ElForm: MockElForm,
          ElFormItem: MockElFormItem,
          ElInput: MockElInput,
          ElButton: MockElButton
        }
      }
    })

    await router.push('/login')
  }

  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
  })

  describe('Component Rendering', () => {
    it('should render login form correctly', async () => {
      await setupTest()
      expect(wrapper.find('.login-container').exists()).toBe(true)
      expect(wrapper.find('.login-box').exists()).toBe(true)
      expect(wrapper.find('.login-title').text()).toContain('留声机体验预约平台')
    })

    it('should display account information', async () => {
      await setupTest()
      const text = wrapper.text()
      expect(text).toContain('管理员')
      expect(text).toContain('讲解员')
      expect(text).toContain('修护员')
    })
  })

  describe('Form Initial State', () => {
    it('should have empty username and password initially', async () => {
      await setupTest()
      expect(wrapper.vm.form.username).toBe('')
      expect(wrapper.vm.form.password).toBe('')
    })

    it('should have loading set to false initially', async () => {
      await setupTest()
      expect(wrapper.vm.loading).toBe(false)
    })
  })

  describe('Login Functionality', () => {
    it('should call login API with correct credentials', async () => {
      await setupTest()

      wrapper.vm.form.username = 'admin'
      wrapper.vm.form.password = 'admin123'

      request.post.mockResolvedValue({
        token: 'test-token',
        user: { id: 1, username: 'admin', role: 'admin', name: '管理员' }
      })

      await wrapper.vm.handleLogin()

      expect(request.post).toHaveBeenCalledWith('/auth/login', {
        username: 'admin',
        password: 'admin123'
      })
    })

    it('should store token and user info on successful login', async () => {
      await setupTest()

      const mockResponse = {
        token: 'test-token-123',
        user: { id: 1, username: 'admin', role: 'admin', name: '管理员' }
      }
      request.post.mockResolvedValue(mockResponse)

      wrapper.vm.form.username = 'admin'
      wrapper.vm.form.password = 'admin123'
      await wrapper.vm.handleLogin()

      expect(localStorage.getItem('token')).toBe('test-token-123')
      expect(JSON.parse(localStorage.getItem('user'))).toEqual(mockResponse.user)
    })

    it('should show success message on successful login', async () => {
      await setupTest()

      request.post.mockResolvedValue({
        token: 'test-token',
        user: { id: 1, username: 'admin', role: 'admin', name: '管理员' }
      })

      wrapper.vm.form.username = 'admin'
      wrapper.vm.form.password = 'admin123'
      await wrapper.vm.handleLogin()

      expect(ElMessage.success).toHaveBeenCalledWith('登录成功')
    })

    it('should redirect to home on successful login', async () => {
      await setupTest()
      const pushSpy = vi.spyOn(router, 'push')

      request.post.mockResolvedValue({
        token: 'test-token',
        user: { id: 1, username: 'admin', role: 'admin', name: '管理员' }
      })

      wrapper.vm.form.username = 'admin'
      wrapper.vm.form.password = 'admin123'
      await wrapper.vm.handleLogin()

      expect(pushSpy).toHaveBeenCalledWith('/')
    })

    it('should handle login error gracefully', async () => {
      await setupTest()

      request.post.mockRejectedValue(new Error('Login failed'))

      wrapper.vm.form.username = 'admin'
      wrapper.vm.form.password = 'wrong'
      await wrapper.vm.handleLogin()

      expect(localStorage.getItem('token')).toBeNull()
    })

    it('should set loading to true during login', async () => {
      await setupTest()

      let resolveValidate
      wrapper.vm.formRef.validate = vi.fn().mockReturnValue(
        new Promise(resolve => {
          resolveValidate = resolve
        })
      )

      let resolveRequest
      request.post.mockReturnValue(
        new Promise(resolve => {
          resolveRequest = resolve
        })
      )

      wrapper.vm.form.username = 'admin'
      wrapper.vm.form.password = 'admin123'
      const loginPromise = wrapper.vm.handleLogin()

      resolveValidate(true)
      await Promise.resolve()

      expect(wrapper.vm.loading).toBe(true)

      resolveRequest({
        token: 'test-token',
        user: { id: 1, username: 'admin', role: 'admin', name: '管理员' }
      })
      await loginPromise

      expect(wrapper.vm.loading).toBe(false)
    })

    it('should set loading to false even if login fails', async () => {
      await setupTest()

      request.post.mockRejectedValue(new Error('Login failed'))

      wrapper.vm.form.username = 'admin'
      wrapper.vm.form.password = 'wrong'
      await wrapper.vm.handleLogin()

      expect(wrapper.vm.loading).toBe(false)
    })
  })

  describe('Different User Roles', () => {
    it('should handle guide user login', async () => {
      await setupTest()

      request.post.mockResolvedValue({
        token: 'guide-token',
        user: { id: 2, username: 'guide', role: 'guide', name: '讲解员' }
      })

      wrapper.vm.form.username = 'guide'
      wrapper.vm.form.password = 'guide123'
      await wrapper.vm.handleLogin()

      const user = JSON.parse(localStorage.getItem('user'))
      expect(user.role).toBe('guide')
    })

    it('should handle repair user login', async () => {
      await setupTest()

      request.post.mockResolvedValue({
        token: 'repair-token',
        user: { id: 3, username: 'repair', role: 'repair', name: '修护员' }
      })

      wrapper.vm.form.username = 'repair'
      wrapper.vm.form.password = 'repair123'
      await wrapper.vm.handleLogin()

      const user = JSON.parse(localStorage.getItem('user'))
      expect(user.role).toBe('repair')
    })
  })
})
