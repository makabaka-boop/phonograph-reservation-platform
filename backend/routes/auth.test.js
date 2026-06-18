const request = require('supertest')
const express = require('express')
const bcrypt = require('bcryptjs')
const jwt = require('jsonwebtoken')

jest.mock('../database', () => ({
  get: jest.fn(),
  run: jest.fn()
}))

const { router: authRouter } = require('../routes/auth')
const { JWT_SECRET } = require('../middleware/auth')
const db = require('../database')

describe('Auth 路由', () => {
  let app

  beforeAll(() => {
    app = express()
    app.use(express.json())
    app.use('/api/auth', authRouter)
  })

  beforeEach(() => {
    jest.clearAllMocks()
  })

  describe('POST /api/auth/login', () => {
    it('用户不存在时应该返回 401', async () => {
      db.get.mockResolvedValue(null)

      const response = await request(app)
        .post('/api/auth/login')
        .send({ username: 'nonexistent', password: 'password123' })

      expect(response.statusCode).toBe(401)
      expect(response.body.error).toBe('用户名或密码错误')
      expect(db.get).toHaveBeenCalledWith(
        'SELECT * FROM users WHERE username = ?',
        ['nonexistent']
      )
    })

    it('密码错误时应该返回 401', async () => {
      const mockUser = {
        id: 1,
        username: 'testuser',
        password: await bcrypt.hash('correctpassword', 10),
        role: 'admin',
        name: '测试用户'
      }
      db.get.mockResolvedValue(mockUser)

      const response = await request(app)
        .post('/api/auth/login')
        .send({ username: 'testuser', password: 'wrongpassword' })

      expect(response.statusCode).toBe(401)
      expect(response.body.error).toBe('用户名或密码错误')
    })

    it('用户名和密码正确时应该返回 token 和用户信息', async () => {
      const mockUser = {
        id: 1,
        username: 'admin',
        password: await bcrypt.hash('admin123', 10),
        role: 'admin',
        name: '系统管理员'
      }
      db.get.mockResolvedValue(mockUser)

      const response = await request(app)
        .post('/api/auth/login')
        .send({ username: 'admin', password: 'admin123' })

      expect(response.statusCode).toBe(200)
      expect(response.body.token).toBeDefined()
      expect(response.body.user).toBeDefined()
      expect(response.body.user.id).toBe(mockUser.id)
      expect(response.body.user.username).toBe(mockUser.username)
      expect(response.body.user.role).toBe(mockUser.role)
      expect(response.body.user.name).toBe(mockUser.name)
      expect(response.body.user.password).toBeUndefined()
    })

    it('返回的 token 应该包含正确的用户信息', async () => {
      const mockUser = {
        id: 2,
        username: 'guide',
        password: await bcrypt.hash('guide123', 10),
        role: 'guide',
        name: '讲解员小王'
      }
      db.get.mockResolvedValue(mockUser)

      const response = await request(app)
        .post('/api/auth/login')
        .send({ username: 'guide', password: 'guide123' })

      const decoded = jwt.verify(response.body.token, JWT_SECRET)
      expect(decoded.id).toBe(mockUser.id)
      expect(decoded.username).toBe(mockUser.username)
      expect(decoded.role).toBe(mockUser.role)
      expect(decoded.name).toBe(mockUser.name)
    })

    it('返回的 token 应该有过期时间', async () => {
      const mockUser = {
        id: 1,
        username: 'admin',
        password: await bcrypt.hash('admin123', 10),
        role: 'admin',
        name: '系统管理员'
      }
      db.get.mockResolvedValue(mockUser)

      const response = await request(app)
        .post('/api/auth/login')
        .send({ username: 'admin', password: 'admin123' })

      const decoded = jwt.verify(response.body.token, JWT_SECRET)
      expect(decoded.exp).toBeDefined()
      expect(decoded.iat).toBeDefined()
      const expiresIn = decoded.exp - decoded.iat
      expect(expiresIn).toBe(24 * 60 * 60)
    })

    it('数据库查询出错时应该返回 500', async () => {
      db.get.mockRejectedValue(new Error('数据库连接失败'))

      const response = await request(app)
        .post('/api/auth/login')
        .send({ username: 'admin', password: 'admin123' })

      expect(response.statusCode).toBe(500)
      expect(response.body.error).toBe('数据库连接失败')
    })

    it('空用户名应该返回 401', async () => {
      db.get.mockResolvedValue(null)

      const response = await request(app)
        .post('/api/auth/login')
        .send({ username: '', password: 'admin123' })

      expect(response.statusCode).toBe(401)
    })

    it('空密码应该返回 401', async () => {
      const mockUser = {
        id: 1,
        username: 'admin',
        password: await bcrypt.hash('admin123', 10),
        role: 'admin',
        name: '系统管理员'
      }
      db.get.mockResolvedValue(mockUser)

      const response = await request(app)
        .post('/api/auth/login')
        .send({ username: 'admin', password: '' })

      expect(response.statusCode).toBe(401)
    })
  })
})
