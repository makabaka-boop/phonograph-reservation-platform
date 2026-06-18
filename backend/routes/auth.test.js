const express = require('express')
const request = require('supertest')
const bcrypt = require('bcryptjs')
const jwt = require('jsonwebtoken')

const mockGet = jest.fn()
const mockRun = jest.fn()
const mockAll = jest.fn()

jest.mock('../database', () => ({
  get: (...args) => mockGet(...args),
  run: (...args) => mockRun(...args),
  all: (...args) => mockAll(...args),
  initDatabase: jest.fn().mockResolvedValue(),
  migrateDatabase: jest.fn().mockResolvedValue()
}))

const { router: authRouter, initDefaultUsers } = require('./auth')

describe('认证路由', () => {
  let app

  beforeEach(() => {
    jest.clearAllMocks()
    app = express()
    app.use(express.json())
    app.use('/api/auth', authRouter)
  })

  describe('POST /api/auth/login', () => {
    it('用户名不存在时应返回 401', async () => {
      mockGet.mockResolvedValue(undefined)

      const res = await request(app)
        .post('/api/auth/login')
        .send({ username: 'nonexistent', password: 'password' })

      expect(res.statusCode).toBe(401)
      expect(res.body.error).toBe('用户名或密码错误')
    })

    it('密码错误时应返回 401', async () => {
      const hashedPassword = bcrypt.hashSync('correct_password', 10)
      mockGet.mockResolvedValue({
        id: 1,
        username: 'admin',
        password: hashedPassword,
        role: 'admin',
        name: '管理员'
      })

      const res = await request(app)
        .post('/api/auth/login')
        .send({ username: 'admin', password: 'wrong_password' })

      expect(res.statusCode).toBe(401)
      expect(res.body.error).toBe('用户名或密码错误')
    })

    it('用户名和密码正确时应返回 token 和用户信息', async () => {
      const hashedPassword = bcrypt.hashSync('admin123', 10)
      mockGet.mockResolvedValue({
        id: 1,
        username: 'admin',
        password: hashedPassword,
        role: 'admin',
        name: '系统管理员'
      })

      const res = await request(app)
        .post('/api/auth/login')
        .send({ username: 'admin', password: 'admin123' })

      expect(res.statusCode).toBe(200)
      expect(res.body.token).toBeDefined()
      expect(res.body.user).toBeDefined()
      expect(res.body.user.username).toBe('admin')
      expect(res.body.user.role).toBe('admin')
      expect(res.body.user.name).toBe('系统管理员')
      expect(res.body.user.password).toBeUndefined()
    })

    it('返回的 token 应包含正确的用户信息', async () => {
      const hashedPassword = bcrypt.hashSync('admin123', 10)
      mockGet.mockResolvedValue({
        id: 1,
        username: 'admin',
        password: hashedPassword,
        role: 'admin',
        name: '系统管理员'
      })

      const res = await request(app)
        .post('/api/auth/login')
        .send({ username: 'admin', password: 'admin123' })

      const decoded = jwt.verify(res.body.token, process.env.JWT_SECRET || 'gramophone_secret_key_2024')
      expect(decoded.id).toBe(1)
      expect(decoded.username).toBe('admin')
      expect(decoded.role).toBe('admin')
      expect(decoded.name).toBe('系统管理员')
    })

    it('数据库查询出错时应返回 500', async () => {
      mockGet.mockRejectedValue(new Error('Database error'))

      const res = await request(app)
        .post('/api/auth/login')
        .send({ username: 'admin', password: 'admin123' })

      expect(res.statusCode).toBe(500)
      expect(res.body.error).toBe('Database error')
    })

    it('请求体为空时应正常处理', async () => {
      mockGet.mockResolvedValue(undefined)

      const res = await request(app)
        .post('/api/auth/login')
        .send({})

      expect(res.statusCode).toBe(401)
    })
  })

  describe('initDefaultUsers 函数', () => {
    it('管理员已存在时不应创建用户', async () => {
      mockGet.mockResolvedValue({ id: 1 })

      await initDefaultUsers()

      expect(mockRun).not.toHaveBeenCalled()
    })

    it('管理员不存在时应创建三个默认用户', async () => {
      mockGet.mockResolvedValue(undefined)
      mockRun.mockResolvedValue({ id: 1 })

      await initDefaultUsers()

      expect(mockRun).toHaveBeenCalledTimes(3)
    })

    it('创建的管理员用户角色应为 admin', async () => {
      mockGet.mockResolvedValue(undefined)
      mockRun.mockResolvedValue({ id: 1 })

      await initDefaultUsers()

      const adminCall = mockRun.mock.calls.find(call => call[1][0] === 'admin')
      expect(adminCall).toBeDefined()
      expect(adminCall[1][2]).toBe('admin')
    })

    it('创建的讲解员用户角色应为 guide', async () => {
      mockGet.mockResolvedValue(undefined)
      mockRun.mockResolvedValue({ id: 2 })

      await initDefaultUsers()

      const guideCall = mockRun.mock.calls.find(call => call[1][0] === 'guide')
      expect(guideCall).toBeDefined()
      expect(guideCall[1][2]).toBe('guide')
    })

    it('创建的修护员用户角色应为 repair', async () => {
      mockGet.mockResolvedValue(undefined)
      mockRun.mockResolvedValue({ id: 3 })

      await initDefaultUsers()

      const repairCall = mockRun.mock.calls.find(call => call[1][0] === 'repair')
      expect(repairCall).toBeDefined()
      expect(repairCall[1][2]).toBe('repair')
    })
  })
})
