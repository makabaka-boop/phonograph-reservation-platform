import { describe, it, expect, vi, beforeEach } from 'vitest'

const { mockPush } = vi.hoisted(() => ({
  mockPush: vi.fn()
}))

vi.mock('element-plus', () => ({
  ElMessage: {
    error: vi.fn()
  }
}))

vi.mock('../../src/router', () => ({
  default: {
    push: mockPush
  }
}))

let requestConfig
let requestInterceptors
let responseInterceptors

vi.mock('axios', () => {
  requestInterceptors = { fulfilled: [], rejected: [] }
  responseInterceptors = { fulfilled: [], rejected: [] }

  const instance = {
    interceptors: {
      request: {
        use: (fulfilled, rejected) => {
          requestInterceptors.fulfilled.push(fulfilled)
          requestInterceptors.rejected.push(rejected)
        }
      },
      response: {
        use: (fulfilled, rejected) => {
          responseInterceptors.fulfilled.push(fulfilled)
          responseInterceptors.rejected.push(rejected)
        }
      }
    }
  }

  return {
    default: {
      create: vi.fn((config) => {
        requestConfig = config
        return instance
      })
    }
  }
})

describe('request utils', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    localStorage.getItem.mockImplementation((key) => {
      const store = {}
      return store[key] || null
    })
  })

  it('creates axios instance with correct baseURL and timeout', async () => {
    const axios = (await import('axios')).default
    await import('../../src/utils/request')

    expect(axios.create).toHaveBeenCalledWith({
      baseURL: '/api',
      timeout: 10000
    })
  })

  it('request interceptor adds Bearer token from localStorage when available', async () => {
    localStorage.getItem.mockImplementation((key) => {
      if (key === 'token') return 'test-token-123'
      return null
    })

    await import('../../src/utils/request')

    const config = { headers: {} }
    const result = requestInterceptors.fulfilled[0](config)

    expect(localStorage.getItem).toHaveBeenCalledWith('token')
    expect(result.headers.Authorization).toBe('Bearer test-token-123')
  })

  it('request interceptor works when no token in localStorage', async () => {
    localStorage.getItem.mockImplementation(() => null)

    await import('../../src/utils/request')

    const config = { headers: {} }
    const result = requestInterceptors.fulfilled[0](config)

    expect(localStorage.getItem).toHaveBeenCalledWith('token')
    expect(result.headers.Authorization).toBeUndefined()
  })

  it('response interceptor returns response.data on success', async () => {
    await import('../../src/utils/request')

    const response = { data: { id: 1, name: 'test' } }
    const result = responseInterceptors.fulfilled[0](response)

    expect(result).toEqual({ id: 1, name: 'test' })
  })

  it('response interceptor handles 401 error', async () => {
    const { ElMessage } = await import('element-plus')
    await import('../../src/utils/request')

    const error = {
      response: {
        status: 401
      }
    }

    await expect(responseInterceptors.rejected[0](error)).rejects.toEqual(error)

    expect(localStorage.removeItem).toHaveBeenCalledWith('token')
    expect(localStorage.removeItem).toHaveBeenCalledWith('user')
    expect(mockPush).toHaveBeenCalledWith('/login')
    expect(ElMessage.error).toHaveBeenCalledWith('登录已过期，请重新登录')
  })

  it('response interceptor handles 403 error', async () => {
    const { ElMessage } = await import('element-plus')
    await import('../../src/utils/request')

    const error = {
      response: {
        status: 403
      }
    }

    await expect(responseInterceptors.rejected[0](error)).rejects.toEqual(error)

    expect(ElMessage.error).toHaveBeenCalledWith('权限不足')
  })

  it('response interceptor handles other errors', async () => {
    const { ElMessage } = await import('element-plus')
    await import('../../src/utils/request')

    const error = {
      response: {
        status: 500,
        data: { error: '服务器内部错误' }
      }
    }

    await expect(responseInterceptors.rejected[0](error)).rejects.toEqual(error)

    expect(ElMessage.error).toHaveBeenCalledWith('服务器内部错误')
  })

  it('response interceptor handles network error (no response)', async () => {
    const { ElMessage } = await import('element-plus')
    await import('../../src/utils/request')

    const error = {}

    await expect(responseInterceptors.rejected[0](error)).rejects.toEqual(error)

    expect(ElMessage.error).toHaveBeenCalledWith('网络错误')
  })
})
