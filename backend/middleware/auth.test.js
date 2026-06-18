const jwt = require('jsonwebtoken')
const { authenticate, requireRole, JWT_SECRET } = require('../middleware/auth')

describe('认证中间件', () => {
  describe('JWT_SECRET', () => {
    it('应该有默认的 JWT 密钥', () => {
      expect(JWT_SECRET).toBeDefined()
      expect(typeof JWT_SECRET).toBe('string')
      expect(JWT_SECRET.length).toBeGreaterThan(0)
    })
  })

  describe('authenticate 中间件', () => {
    let mockReq
    let mockRes
    let nextFn

    beforeEach(() => {
      mockReq = {
        headers: {}
      }
      mockRes = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn()
      }
      nextFn = jest.fn()
    })

    it('没有提供 token 时应该返回 401', () => {
      authenticate(mockReq, mockRes, nextFn)

      expect(mockRes.status).toHaveBeenCalledWith(401)
      expect(mockRes.json).toHaveBeenCalledWith({ error: '未提供认证令牌' })
      expect(nextFn).not.toHaveBeenCalled()
    })

    it('Authorization 头格式不正确时应该返回 401', () => {
      mockReq.headers.authorization = 'InvalidFormat'

      authenticate(mockReq, mockRes, nextFn)

      expect(mockRes.status).toHaveBeenCalledWith(401)
      expect(nextFn).not.toHaveBeenCalled()
    })

    it('token 无效时应该返回 401', () => {
      mockReq.headers.authorization = 'Bearer invalid-token-123'

      authenticate(mockReq, mockRes, nextFn)

      expect(mockRes.status).toHaveBeenCalledWith(401)
      expect(mockRes.json).toHaveBeenCalledWith({ error: '无效的认证令牌' })
      expect(nextFn).not.toHaveBeenCalled()
    })

    it('有效 token 时应该解析用户信息并调用 next', () => {
      const payload = { id: 1, username: 'admin', role: 'admin', name: '管理员' }
      const token = jwt.sign(payload, JWT_SECRET, { expiresIn: '1h' })

      mockReq.headers.authorization = `Bearer ${token}`

      authenticate(mockReq, mockRes, nextFn)

      expect(nextFn).toHaveBeenCalled()
      expect(mockReq.user).toBeDefined()
      expect(mockReq.user.id).toBe(payload.id)
      expect(mockReq.user.username).toBe(payload.username)
      expect(mockReq.user.role).toBe(payload.role)
      expect(mockReq.user.name).toBe(payload.name)
    })

    it('过期 token 应该返回 401', () => {
      const payload = { id: 1, username: 'admin', role: 'admin' }
      const token = jwt.sign(payload, JWT_SECRET, { expiresIn: '-1h' })

      mockReq.headers.authorization = `Bearer ${token}`

      authenticate(mockReq, mockRes, nextFn)

      expect(mockRes.status).toHaveBeenCalledWith(401)
      expect(mockRes.json).toHaveBeenCalledWith({ error: '无效的认证令牌' })
      expect(nextFn).not.toHaveBeenCalled()
    })
  })

  describe('requireRole 中间件', () => {
    let mockReq
    let mockRes
    let nextFn

    beforeEach(() => {
      mockReq = {
        user: null
      }
      mockRes = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn()
      }
      nextFn = jest.fn()
    })

    it('未认证用户应该返回 401', () => {
      const middleware = requireRole('admin')

      middleware(mockReq, mockRes, nextFn)

      expect(mockRes.status).toHaveBeenCalledWith(401)
      expect(mockRes.json).toHaveBeenCalledWith({ error: '未认证' })
      expect(nextFn).not.toHaveBeenCalled()
    })

    it('角色不匹配时应该返回 403', () => {
      mockReq.user = { id: 1, username: 'guide', role: 'guide' }
      const middleware = requireRole('admin')

      middleware(mockReq, mockRes, nextFn)

      expect(mockRes.status).toHaveBeenCalledWith(403)
      expect(mockRes.json).toHaveBeenCalledWith({ error: '权限不足' })
      expect(nextFn).not.toHaveBeenCalled()
    })

    it('角色匹配时应该调用 next', () => {
      mockReq.user = { id: 1, username: 'admin', role: 'admin' }
      const middleware = requireRole('admin')

      middleware(mockReq, mockRes, nextFn)

      expect(nextFn).toHaveBeenCalled()
    })

    it('支持多个角色，只要有一个匹配就通过', () => {
      mockReq.user = { id: 1, username: 'guide', role: 'guide' }
      const middleware = requireRole('admin', 'guide')

      middleware(mockReq, mockRes, nextFn)

      expect(nextFn).toHaveBeenCalled()
    })

    it('支持多个角色，都不匹配时返回 403', () => {
      mockReq.user = { id: 1, username: 'repair', role: 'repair' }
      const middleware = requireRole('admin', 'guide')

      middleware(mockReq, mockRes, nextFn)

      expect(mockRes.status).toHaveBeenCalledWith(403)
      expect(nextFn).not.toHaveBeenCalled()
    })
  })
})
