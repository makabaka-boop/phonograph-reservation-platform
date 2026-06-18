import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'

const mockPost = vi.fn()
vi.mock('../utils/request', () => ({
  default: {
    post: (...args) => mockPost(...args)
  }
}))

const mockPush = vi.fn()
vi.mock('vue-router', () => ({
  useRouter: () => ({ push: mockPush }),
  createRouter: vi.fn(),
  createWebHistory: vi.fn()
}))

const mockMessageSuccess = vi.fn()
const mockMessageError = vi.fn()
vi.mock('element-plus', () => ({
  ElMessage: {
    success: (...args) => mockMessageSuccess(...args),
    error: (...args) => mockMessageError(...args)
  }
}))

describe('Login 组件', () => {
  let wrapper
  let vm

  beforeEach(async () => {
    vi.clearAllMocks()
    localStorage.clear()

    const Login = (await import('../views/Login.vue')).default
    wrapper = mount(Login, {
      global: {
        stubs: {
          'el-form': true,
          'el-form-item': true,
          'el-input': true,
          'el-button': true
        }
      }
    })
    vm = wrapper.vm
  })

  it('应正确渲染登录容器', () => {
    expect(wrapper.find('.login-container').exists()).toBe(true)
    expect(wrapper.find('.login-box').exists()).toBe(true)
  })

  it('应显示登录标题', () => {
    expect(wrapper.find('.login-title').text()).toContain('留声机体验预约平台')
  })

  it('初始状态下表单数据应为空', () => {
    expect(vm.form.username).toBe('')
    expect(vm.form.password).toBe('')
  })

  it('初始状态下 loading 应为 false', () => {
    expect(vm.loading).toBe(false)
  })

  it('应显示默认账号提示', () => {
    const text = wrapper.text()
    expect(text).toContain('管理员: admin / admin123')
    expect(text).toContain('讲解员: guide / guide123')
    expect(text).toContain('修护员: repair / repair123')
  })
})

describe('Login 组件 - 登录逻辑', () => {
  let wrapper
  let vm

  beforeEach(async () => {
    vi.clearAllMocks()
    localStorage.clear()

    const Login = (await import('../views/Login.vue')).default
    wrapper = mount(Login, {
      global: {
        stubs: {
          'el-form': true,
          'el-form-item': true,
          'el-input': true,
          'el-button': true
        }
      }
    })
    vm = wrapper.vm
    vm.formRef = {
      validate: vi.fn().mockResolvedValue(true)
    }
  })

  it('登录成功时应存储 token 和 user 信息', async () => {
    const mockResponse = {
      token: 'test-token-123',
      user: {
        id: 1,
        username: 'admin',
        role: 'admin',
        name: '系统管理员'
      }
    }
    mockPost.mockResolvedValue(mockResponse)

    vm.form.username = 'admin'
    vm.form.password = 'admin123'
    await vm.handleLogin()

    expect(localStorage.getItem('token')).toBe('test-token-123')
    expect(JSON.parse(localStorage.getItem('user'))).toEqual(mockResponse.user)
  })

  it('登录成功后应跳转到首页', async () => {
    mockPost.mockResolvedValue({
      token: 'test-token',
      user: { id: 1, username: 'admin', role: 'admin', name: '系统管理员' }
    })

    await vm.handleLogin()

    expect(mockPush).toHaveBeenCalledWith('/')
  })

  it('登录成功后应显示成功提示', async () => {
    mockPost.mockResolvedValue({
      token: 'test-token',
      user: { id: 1, username: 'admin', role: 'admin', name: '系统管理员' }
    })

    await vm.handleLogin()

    expect(mockMessageSuccess).toHaveBeenCalledWith('登录成功')
  })

  it('登录请求期间 loading 状态应正确变化', async () => {
    let resolvePost
    const postPromise = new Promise(resolve => {
      resolvePost = resolve
    })
    mockPost.mockReturnValue(postPromise)

    vm.formRef.validate = vi.fn().mockResolvedValue(true)

    const loginPromise = vm.handleLogin()
    
    await nextTick()
    await nextTick()
    
    expect(vm.loading).toBe(true)

    resolvePost({
      token: 'test-token',
      user: { id: 1, username: 'admin', role: 'admin', name: '系统管理员' }
    })
    
    await loginPromise
    expect(vm.loading).toBe(false)
  })

  it('登录失败时 loading 应重置为 false', async () => {
    mockPost.mockRejectedValue(new Error('登录失败'))

    await vm.handleLogin()
    expect(vm.loading).toBe(false)
  })

  it('应调用正确的登录接口', async () => {
    mockPost.mockResolvedValue({
      token: 'test-token',
      user: { id: 1, username: 'admin', role: 'admin', name: '系统管理员' }
    })

    vm.form.username = 'testuser'
    vm.form.password = 'testpass'
    await vm.handleLogin()

    expect(mockPost).toHaveBeenCalledWith('/auth/login', {
      username: 'testuser',
      password: 'testpass'
    })
  })

  it('表单验证失败时不应发送请求', async () => {
    vm.formRef.validate = vi.fn().mockRejectedValue(new Error('验证失败'))

    await vm.handleLogin()

    expect(mockPost).not.toHaveBeenCalled()
    expect(vm.loading).toBe(false)
  })
})
