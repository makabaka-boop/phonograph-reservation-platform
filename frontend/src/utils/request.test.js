import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest'
import { ElMessage } from 'element-plus'

const mockRequest = {
  get: vi.fn(),
  post: vi.fn(),
  put: vi.fn(),
  delete: vi.fn(),
  interceptors: {
    request: { use: vi.fn() },
    response: { use: vi.fn() }
  }
}

vi.mock('axios', () => ({
  default: {
    create: vi.fn(() => mockRequest)
  }
}))

vi.mock('element-plus', () => ({
  ElMessage: {
    error: vi.fn(),
    success: vi.fn()
  }
}))

vi.mock('../router', () => ({
  default: {
    push: vi.fn()
  }
}))

describe('request 工具模块', () => {
  let requestInterceptor
  let responseInterceptor
  let responseErrorHandler
  let router

  beforeAll(async () => {
    await import('./request')
    router = (await import('../router')).default
    requestInterceptor = mockRequest.interceptors.request.use.mock.calls[0][0]
    responseInterceptor = mockRequest.interceptors.response.use.mock.calls[0][0]
    responseErrorHandler = mockRequest.interceptors.response.use.mock.calls[0][1]
  })

  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
  })

  describe('请求拦截器', () => {
    it('当存在 token 时，应在请求头中添加 Authorization', () => {
      localStorage.setItem('token', 'test-token-123')
      const config = { headers: {} }
      const result = requestInterceptor(config)
      expect(result.headers.Authorization).toBe('Bearer test-token-123')
    })

    it('当不存在 token 时，不应添加 Authorization 头', () => {
      const config = { headers: {} }
      const result = requestInterceptor(config)
      expect(result.headers.Authorization).toBeUndefined()
    })

    it('应返回配置对象', () => {
      const config = { headers: {} }
      const result = requestInterceptor(config)
      expect(result).toBe(config)
    })
  })

  describe('响应拦截器', () => {
    it('应返回响应数据', () => {
      const response = { data: { code: 200, message: 'success' } }
      const result = responseInterceptor(response)
      expect(result).toEqual(response.data)
    })
  })

  describe('响应错误处理', () => {
    it('401 错误应清除本地存储并跳转到登录页', async () => {
      localStorage.setItem('token', 'test-token')
      localStorage.setItem('user', JSON.stringify({ name: 'test' }))

      const error = {
        response: {
          status: 401,
          data: { error: '未授权' }
        }
      }

      await expect(responseErrorHandler(error)).rejects.toBe(error)

      expect(localStorage.getItem('token')).toBeNull()
      expect(localStorage.getItem('user')).toBeNull()
      expect(router.push).toHaveBeenCalledWith('/login')
      expect(ElMessage.error).toHaveBeenCalledWith('登录已过期，请重新登录')
    })

    it('403 错误应显示权限不足提示', async () => {
      const error = {
        response: {
          status: 403,
          data: { error: '禁止访问' }
        }
      }

      await expect(responseErrorHandler(error)).rejects.toBe(error)
      expect(ElMessage.error).toHaveBeenCalledWith('权限不足')
    })

    it('其他错误应显示错误信息', async () => {
      const error = {
        response: {
          status: 500,
          data: { error: '服务器错误' }
        }
      }

      await expect(responseErrorHandler(error)).rejects.toBe(error)
      expect(ElMessage.error).toHaveBeenCalledWith('服务器错误')
    })

    it('无响应错误信息时应显示默认错误信息', async () => {
      const error = {
        response: {
          status: 500,
          data: {}
        }
      }

      await expect(responseErrorHandler(error)).rejects.toBe(error)
      expect(ElMessage.error).toHaveBeenCalledWith('请求失败')
    })

    it('网络错误应显示网络错误提示', async () => {
      const error = new Error('Network Error')

      await expect(responseErrorHandler(error)).rejects.toThrow('Network Error')
      expect(ElMessage.error).toHaveBeenCalledWith('网络错误')
    })

    it('应返回 rejected promise', () => {
      const error = new Error('test error')
      const result = responseErrorHandler(error)
      expect(result).rejects.toThrow('test error')
    })
  })
})
