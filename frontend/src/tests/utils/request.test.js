import { describe, it, expect, beforeEach, vi } from 'vitest'
import axios from 'axios'

vi.mock('axios', () => {
  const mockInstance = {
    interceptors: {
      request: { use: vi.fn() },
      response: { use: vi.fn() }
    },
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn()
  }
  return {
    default: {
      create: vi.fn(() => mockInstance)
    }
  }
})

vi.mock('element-plus', () => ({
  ElMessage: {
    error: vi.fn(),
    success: vi.fn(),
    warning: vi.fn()
  }
}))

vi.mock('../../router', () => ({
  default: {
    push: vi.fn()
  }
}))

describe('request utility', () => {
  let request
  let ElMessage
  let router
  let requestInterceptor
  let requestErrorHandler
  let responseSuccessHandler
  let responseErrorHandler

  beforeAll(async () => {
    request = (await import('../../utils/request')).default
    ElMessage = (await import('element-plus')).ElMessage
    router = (await import('../../router')).default

    const mockInstance = axios.create.mock.results[0].value
    requestInterceptor = mockInstance.interceptors.request.use.mock.calls[0][0]
    requestErrorHandler = mockInstance.interceptors.request.use.mock.calls[0][1]
    responseSuccessHandler = mockInstance.interceptors.response.use.mock.calls[0][0]
    responseErrorHandler = mockInstance.interceptors.response.use.mock.calls[0][1]
  })

  beforeEach(() => {
    ElMessage.error.mockClear()
    ElMessage.success.mockClear()
    ElMessage.warning.mockClear()
    router.push.mockClear()
    localStorage.clear()
  })

  describe('axios instance creation', () => {
    it('should create axios instance with correct config', () => {
      expect(axios.create).toHaveBeenCalledWith({
        baseURL: '/api',
        timeout: 10000
      })
    })

    it('should register request interceptor', () => {
      const mockInstance = axios.create.mock.results[0].value
      expect(mockInstance.interceptors.request.use).toHaveBeenCalled()
    })

    it('should register response interceptor', () => {
      const mockInstance = axios.create.mock.results[0].value
      expect(mockInstance.interceptors.response.use).toHaveBeenCalled()
    })
  })

  describe('request interceptor', () => {
    it('should add Authorization header when token exists', () => {
      localStorage.setItem('token', 'test-token')

      const config = { headers: {} }
      const result = requestInterceptor(config)

      expect(result.headers.Authorization).toBe('Bearer test-token')
    })

    it('should not add Authorization header when no token', () => {
      const config = { headers: {} }
      const result = requestInterceptor(config)

      expect(result.headers.Authorization).toBeUndefined()
    })

    it('should return config in request interceptor', () => {
      const config = { headers: { 'Content-Type': 'application/json' } }
      const result = requestInterceptor(config)

      expect(result).toBe(config)
    })

    it('should have request error handler that rejects', () => {
      const error = new Error('Request error')

      return requestErrorHandler(error).catch(err => {
        expect(err).toBe(error)
      })
    })
  })

  describe('response interceptor', () => {
    it('should return response.data on success', () => {
      const response = { data: { success: true, message: 'ok' } }
      const result = responseSuccessHandler(response)

      expect(result).toEqual(response.data)
    })

    it('should handle 401 error by clearing token and redirecting', () => {
      localStorage.setItem('token', 'test-token')
      localStorage.setItem('user', JSON.stringify({ id: 1 }))

      const error = {
        response: {
          status: 401,
          data: { error: 'Unauthorized' }
        }
      }

      return responseErrorHandler(error).catch(err => {
        expect(localStorage.getItem('token')).toBeNull()
        expect(localStorage.getItem('user')).toBeNull()
        expect(router.push).toHaveBeenCalledWith('/login')
        expect(ElMessage.error).toHaveBeenCalledWith('登录已过期，请重新登录')
      })
    })

    it('should handle 403 error with permission message', () => {
      const error = {
        response: {
          status: 403,
          data: { error: 'Forbidden' }
        }
      }

      return responseErrorHandler(error).catch(err => {
        expect(ElMessage.error).toHaveBeenCalledWith('权限不足')
      })
    })

    it('should handle other errors with error message from response', () => {
      const error = {
        response: {
          status: 400,
          data: { error: 'Bad request' }
        }
      }

      return responseErrorHandler(error).catch(err => {
        expect(ElMessage.error).toHaveBeenCalledWith('Bad request')
      })
    })

    it('should handle network error without response', () => {
      const error = new Error('Network error')

      return responseErrorHandler(error).catch(err => {
        expect(ElMessage.error).toHaveBeenCalledWith('网络错误')
      })
    })

    it('should use default error message when response has no error field', () => {
      const error = {
        response: {
          status: 500,
          data: {}
        }
      }

      return responseErrorHandler(error).catch(err => {
        expect(ElMessage.error).toHaveBeenCalledWith('请求失败')
      })
    })
  })
})
