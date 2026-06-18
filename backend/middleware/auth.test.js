const jwt = require('jsonwebtoken')
const { authenticate, requireRole, JWT_SECRET } = require('../middleware/auth')

describe('认证中间件', () => {
  describe('JWT_SECRET', () => {
    it('应使用环境变量或默认密钥', () => {
      expect(JWT_SECRET).toBeDefined()
      expect(typeof JWT_SECRET).toBe('string')
    })
  })

  describe('authenticate 中间件', () => {
    let mockReq
    let mockRes
    let mockNext

    beforeEach(() => {
      mockReq = { headers: {} }
      mockRes = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn()
      }
      mockNext = jest.fn()
    })

    it('未提供 token 时应返回 401', () => {
      authenticate(mockReq, mockRes, mockNext)

      expect(mockRes.status).toHaveBeenCalledWith(401)
      expect(mockRes.json).toHaveBeenCalledWith({ error: '未提供认证令牌' })
      expect(mockNext).not.toHaveBeenCalled()
    })

    it('Authorization 格式正确但 token 无效时应返回 401', () => {
      mockReq.headers.authorization = 'Bearer invalid-token'

      authenticate(mockReq, mockRes, mockNext)

      expect(mockRes.status).toHaveBeenCalledWith(401)
      expect(mockRes.json).toHaveBeenCalledWith({ error: '无效的认证令牌' })
      expect(mockNext).not.toHaveBeenCalled()
    })

    it('有效的 token 应解码并设置 req.user', () => {
      const payload = { id: 1, username: 'admin', role: 'admin', name: '管理员' }
      const token = jwt.sign(payload, JWT_SECRET)
      mockReq.headers.authorization = `Bearer ${token}`

      authenticate(mockReq, mockRes, mockNext)

      expect(mockNext).toHaveBeenCalled()
      expect(mockReq.user).toMatchObject(payload)
    })

    it('Authorization 头为空时应返回 401', () => {
      mockReq.headers.authorization = ''

      authenticate(mockReq, mockRes, mockNext)

      expect(mockRes.status).toHaveBeenCalledWith(401)
      expect(mockNext).not.toHaveBeenCalled()
    })

    it('Authorization 格式不正确时应返回 401', () => {
      mockReq.headers.authorization = 'InvalidFormat'

      authenticate(mockReq, mockRes, mockNext)

      expect(mockRes.status).toHaveBeenCalledWith(401)
    })
  })

  describe('requireRole 中间件', () => {
    let mockReq
    let mockRes
    let mockNext

    beforeEach(() => {
      mockReq = { user: null }
      mockRes = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn()
      }
      mockNext = jest.fn()
    })

    it('未认证用户应返回 401', () => {
      const middleware = requireRole('admin')
      middleware(mockReq, mockRes, mockNext)

      expect(mockRes.status).toHaveBeenCalledWith(401)
      expect(mockRes.json).toHaveBeenCalledWith({ error: '未认证' })
      expect(mockNext).not.toHaveBeenCalled()
    })

    it('角色不匹配时应返回 403', () => {
      mockReq.user = { role: 'guide' }
      const middleware = requireRole('admin')
      middleware(mockReq, mockRes, mockNext)

      expect(mockRes.status).toHaveBeenCalledWith(403)
      expect(mockRes.json).toHaveBeenCalledWith({ error: '权限不足' })
      expect(mockNext).not.toHaveBeenCalled()
    })

    it('角色匹配时应调用 next', () => {
      mockReq.user = { role: 'admin' }
      const middleware = requireRole('admin')
      middleware(mockReq, mockRes, mockNext)

      expect(mockNext).toHaveBeenCalled()
    })

    it('多个角色中任一匹配时应调用 next', () => {
      mockReq.user = { role: 'guide' }
      const middleware = requireRole('admin', 'guide')
      middleware(mockReq, mockRes, mockNext)

      expect(mockNext).toHaveBeenCalled()
    })

    it('支持任意数量的角色参数', () => {
      mockReq.user = { role: 'repair' }
      const middleware = requireRole('admin', 'guide', 'repair')
      middleware(mockReq, mockRes, mockNext)

      expect(mockNext).toHaveBeenCalled()
    })

    it('用户无 role 属性时应返回 403', () => {
      mockReq.user = {}
      const middleware = requireRole('admin')
      middleware(mockReq, mockRes, mockNext)

      expect(mockRes.status).toHaveBeenCalledWith(403)
    })
  })
})
