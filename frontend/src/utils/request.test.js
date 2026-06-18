import { describe, it, expect, vi, beforeEach } from 'vitest'
import axios from 'axios'

vi.mock('axios', () => {
  const mockAxios = {
    create: vi.fn().mockReturnThis(),
    interceptors: {
      request: { use: vi.fn() },
      response: { use: vi.fn() }
    },
    defaults: {
      baseURL: '/api',
      timeout: 10000
    },
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn()
  }
  return { default: mockAxios }
})

vi.mock('../router', () => ({
  default: {
    push: vi.fn()
  }
}))

vi.mock('element-plus', () => ({
  ElMessage: {
    error: vi.fn(),
    success: vi.fn()
  }
}))

describe('request 工具', () => {
  let request
  let requestInterceptor
  let responseInterceptorSuccess
  let responseInterceptorError

  beforeEach(async () => {
    vi.clearAllMocks()
    vi.resetModules()
    
    const mockAxios = (await import('axios')).default
    mockAxios.create.mockReturnThis()
    mockAxios.interceptors.request.use.mockImplementation((fn) => {
      requestInterceptor = fn
    })
    mockAxios.interceptors.response.use.mockImplementation((successFn, errorFn) => {
      responseInterceptorSuccess = successFn
      responseInterceptorError = errorFn
    })
    
    const requestModule = await import('../utils/request')
    request = requestModule.default
  })

  describe('基础配置', () => {
    it('应该使用 create 创建 axios 实例', async () => {
      const axiosModule = await import('axios')
      expect(axiosModule.default.create).toHaveBeenCalled()
    })

    it('应该有正确的 baseURL', () => {
      expect(request.defaults.baseURL).toBe('/api')
    })

    it('应该有正确的超时时间', () => {
      expect(request.defaults.timeout).toBe(10000)
    })
  })

  describe('请求拦截器', () => {
    it('有 token 时应该添加 Authorization 头', () => {
      localStorage.setItem('token', 'test-token-123')
      
      const config = { headers: {} }
      const result = requestInterceptor(config)
      
      expect(result.headers.Authorization).toBe('Bearer test-token-123')
    })

    it('没有 token 时不添加 Authorization 头', () => {
      const config = { headers: {} }
      const result = requestInterceptor(config)
      
      expect(result.headers.Authorization).toBeUndefined()
    })

    it('应该返回 config 对象', () => {
      const config = { headers: {} }
      const result = requestInterceptor(config)
      
      expect(result).toBe(config)
    })
  })

  describe('响应拦截器 - 成功响应', () => {
    it('应该返回 response.data', () => {
      const response = {
        data: { id: 1, name: 'test' },
        status: 200
      }
      
      const result = responseInterceptorSuccess(response)
      
      expect(result).toEqual({ id: 1, name: 'test' })
    })
  })

  describe('响应拦截器 - 错误响应', () => {
    beforeEach(async () => {
      const routerModule = await import('../router')
      routerModule.default.push.mockReset()
      
      const elementPlusModule = await import('element-plus')
      elementPlusModule.ElMessage.error.mockReset()
    })

    it('401 错误时清除 token 并跳转到登录页', async () => {
      localStorage.setItem('token', 'old-token')
      localStorage.setItem('user', JSON.stringify({ id: 1 }))
      
      const routerModule = await import('../router')
      const elementPlusModule = await import('element-plus')
      
      const error = {
        response: {
          status: 401,
          data: { error: '未授权' }
        }
      }
      
      try {
        await responseInterceptorError(error)
        expect.fail('应该抛出错误')
      } catch (e) {
        expect(e).toBe(error)
        expect(localStorage.getItem('token')).toBeNull()
        expect(localStorage.getItem('user')).toBeNull()
        expect(routerModule.default.push).toHaveBeenCalledWith('/login')
        expect(elementPlusModule.ElMessage.error).toHaveBeenCalledWith('登录已过期，请重新登录')
      }
    })

    it('403 错误时提示权限不足', async () => {
      const elementPlusModule = await import('element-plus')
      
      const error = {
        response: {
          status: 403,
          data: { error: '权限不足' }
        }
      }
      
      try {
        await responseInterceptorError(error)
        expect.fail('应该抛出错误')
      } catch (e) {
        expect(e).toBe(error)
        expect(elementPlusModule.ElMessage.error).toHaveBeenCalledWith('权限不足')
      }
    })

    it('其他错误时显示服务端错误信息', async () => {
      const elementPlusModule = await import('element-plus')
      
      const error = {
        response: {
          status: 500,
          data: { error: '服务器内部错误' }
        }
      }
      
      try {
        await responseInterceptorError(error)
        expect.fail('应该抛出错误')
      } catch (e) {
        expect(e).toBe(error)
        expect(elementPlusModule.ElMessage.error).toHaveBeenCalledWith('服务器内部错误')
      }
    })

    it('没有 error 字段时显示默认错误信息', async () => {
      const elementPlusModule = await import('element-plus')
      
      const error = {
        response: {
          status: 400,
          data: {}
        }
      }
      
      try {
        await responseInterceptorError(error)
        expect.fail('应该抛出错误')
      } catch (e) {
        expect(e).toBe(error)
        expect(elementPlusModule.ElMessage.error).toHaveBeenCalledWith('请求失败')
      }
    })

    it('网络错误时提示网络错误', async () => {
      const elementPlusModule = await import('element-plus')
      
      const error = new Error('Network Error')
      error.response = undefined
      
      try {
        await responseInterceptorError(error)
        expect.fail('应该抛出错误')
      } catch (e) {
        expect(e).toBe(error)
        expect(elementPlusModule.ElMessage.error).toHaveBeenCalledWith('网络错误')
      }
    })

    it('应该返回 rejected promise', async () => {
      const error = {
        response: { status: 500, data: { error: '错误' } }
      }
      
      const result = responseInterceptorError(error)
      
      expect(result).toBeInstanceOf(Promise)
      await expect(result).rejects.toBe(error)
    })
  })

  describe('请求方法', () => {
    it('get 方法应该可调用', async () => {
      const mockData = { success: true }
      request.get.mockResolvedValue(mockData)
      
      const result = await request.get('/test')
      
      expect(result).toEqual(mockData)
      expect(request.get).toHaveBeenCalledWith('/test')
    })

    it('post 方法应该可调用', async () => {
      const mockData = { id: 1 }
      request.post.mockResolvedValue(mockData)
      
      const result = await request.post('/test', { name: 'test' })
      
      expect(result).toEqual(mockData)
      expect(request.post).toHaveBeenCalledWith('/test', { name: 'test' })
    })

    it('put 方法应该可调用', async () => {
      const mockData = { success: true }
      request.put.mockResolvedValue(mockData)
      
      const result = await request.put('/test/1', { name: 'updated' })
      
      expect(result).toEqual(mockData)
      expect(request.put).toHaveBeenCalledWith('/test/1', { name: 'updated' })
    })

    it('delete 方法应该可调用', async () => {
      const mockData = { success: true }
      request.delete.mockResolvedValue(mockData)
      
      const result = await request.delete('/test/1')
      
      expect(result).toEqual(mockData)
      expect(request.delete).toHaveBeenCalledWith('/test/1')
    })
  })
})
