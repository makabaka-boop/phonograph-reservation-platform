import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import Login from '../../src/views/Login.vue'

const { mockPush, mockPost, mockElMessageSuccess, mockElMessageError } = vi.hoisted(() => ({
  mockPush: vi.fn(),
  mockPost: vi.fn(),
  mockElMessageSuccess: vi.fn(),
  mockElMessageError: vi.fn()
}))

vi.mock('vue-router', () => ({
  useRouter: () => ({
    push: mockPush
  }),
  useRoute: () => ({})
}))

vi.mock('../../src/utils/request', () => ({
  default: {
    post: mockPost
  }
}))

vi.mock('element-plus', () => ({
  ElMessage: {
    success: mockElMessageSuccess,
    error: mockElMessageError
  }
}))

describe('Login.vue', () => {
  let wrapper

  const mountComponent = () => {
    return mount(Login, {
      global: {
        stubs: {
          'el-form': {
            name: 'el-form',
            template: '<form><slot /></form>',
            methods: {
              validate: vi.fn().mockResolvedValue(true)
            }
          },
          'el-form-item': {
            name: 'el-form-item',
            template: '<div><slot /></div>',
            props: ['label', 'prop', 'rules']
          },
          'el-input': {
            name: 'el-input',
            template: '<input />',
            props: ['modelValue', 'placeholder', 'type'],
            emits: ['update:modelValue', 'keyup']
          },
          'el-button': {
            name: 'el-button',
            template: '<button :disabled="loading" @click="$emit(\'click\')"><slot /></button>',
            props: ['loading', 'type'],
            emits: ['click']
          }
        }
      }
    })
  }

  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
  })

  it('renders login form with title, username input, password input, and login button', () => {
    wrapper = mountComponent()

    expect(wrapper.find('.login-title').text()).toContain('留声机体验预约平台')
    expect(wrapper.findComponent({ name: 'el-form' }).exists()).toBe(true)
    const formItems = wrapper.findAllComponents({ name: 'el-form-item' })
    expect(formItems.length).toBeGreaterThanOrEqual(3)
  })

  it('form has validation rules for username and password', () => {
    wrapper = mountComponent()

    const formItems = wrapper.findAllComponents({ name: 'el-form-item' })
    const usernameItem = formItems.find(item => item.props('prop') === 'username')
    const passwordItem = formItems.find(item => item.props('prop') === 'password')

    expect(usernameItem).toBeDefined()
    expect(usernameItem.props('rules')).toBeDefined()
    expect(passwordItem).toBeDefined()
    expect(passwordItem.props('rules')).toBeDefined()
  })

  it('handleLogin calls validate on the form', async () => {
    wrapper = mountComponent()
    mockPost.mockResolvedValue({ token: 'test-token', user: { id: 1, role: 'admin' } })

    const form = wrapper.findComponent({ name: 'el-form' })
    const validateSpy = vi.spyOn(form.vm, 'validate').mockResolvedValue(true)

    await wrapper.findComponent({ name: 'el-button' }).vm.$emit('click')
    await flushPromises()

    expect(validateSpy).toHaveBeenCalled()
  })

  it('handleLogin makes POST request to /auth/login with form data', async () => {
    wrapper = mountComponent()
    mockPost.mockResolvedValue({ token: 'test-token', user: { id: 1, role: 'admin' } })

    await wrapper.findComponent({ name: 'el-button' }).vm.$emit('click')
    await flushPromises()

    expect(mockPost).toHaveBeenCalledWith('/auth/login', expect.objectContaining({
      username: '',
      password: ''
    }))
  })

  it('handleLogin stores token and user in localStorage on success', async () => {
    wrapper = mountComponent()
    const responseData = { token: 'test-token-abc', user: { id: 1, role: 'admin' } }
    mockPost.mockResolvedValue(responseData)

    await wrapper.findComponent({ name: 'el-button' }).vm.$emit('click')
    await flushPromises()

    expect(localStorage.setItem).toHaveBeenCalledWith('token', 'test-token-abc')
    expect(localStorage.setItem).toHaveBeenCalledWith('user', JSON.stringify({ id: 1, role: 'admin' }))
  })

  it('handleLogin shows success message on successful login', async () => {
    wrapper = mountComponent()
    mockPost.mockResolvedValue({ token: 'test-token', user: { id: 1, role: 'admin' } })

    await wrapper.findComponent({ name: 'el-button' }).vm.$emit('click')
    await flushPromises()

    expect(mockElMessageSuccess).toHaveBeenCalledWith('登录成功')
  })

  it('handleLogin navigates to / on successful login', async () => {
    wrapper = mountComponent()
    mockPost.mockResolvedValue({ token: 'test-token', user: { id: 1, role: 'admin' } })

    await wrapper.findComponent({ name: 'el-button' }).vm.$emit('click')
    await flushPromises()

    expect(mockPush).toHaveBeenCalledWith('/')
  })

  it('handleLogin sets loading state during login', async () => {
    wrapper = mountComponent()
    let resolvePost
    mockPost.mockImplementation(() => new Promise(resolve => { resolvePost = resolve }))

    await wrapper.findComponent({ name: 'el-button' }).vm.$emit('click')
    await flushPromises()

    const button = wrapper.findComponent({ name: 'el-button' })
    expect(button.props('loading')).toBe(true)

    resolvePost({ token: 'test-token', user: { id: 1, role: 'admin' } })
    await flushPromises()
  })

  it('handleLogin resets loading state after login (even on error)', async () => {
    wrapper = mountComponent()
    mockPost.mockRejectedValue(new Error('login failed'))

    await wrapper.findComponent({ name: 'el-button' }).vm.$emit('click')
    await flushPromises()

    const button = wrapper.findComponent({ name: 'el-button' })
    expect(button.props('loading')).toBe(false)
  })
})
