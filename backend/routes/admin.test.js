const express = require('express')
const request = require('supertest')

const mockGet = jest.fn()
const mockRun = jest.fn()
const mockAll = jest.fn()

jest.mock('../database', () => ({
  get: (...args) => mockGet(...args),
  run: (...args) => mockRun(...args),
  all: (...args) => mockAll(...args)
}))

jest.mock('../middleware/auth', () => ({
  authenticate: (req, res, next) => {
    req.user = { id: 1, username: 'admin', role: 'admin', name: '管理员' }
    next()
  },
  requireRole: (...roles) => (req, res, next) => {
    if (roles.includes(req.user.role)) {
      next()
    } else {
      res.status(403).json({ error: '权限不足' })
    }
  },
  JWT_SECRET: 'test_secret'
}))

const adminRouter = require('./admin')

describe('管理员路由', () => {
  let app

  beforeEach(() => {
    jest.clearAllMocks()
    app = express()
    app.use(express.json())
    app.use('/api/admin', adminRouter)
  })

  describe('GET /api/admin/machines', () => {
    it('应返回机器列表', async () => {
      const mockMachines = [
        { id: 1, name: '机器1', model: 'Model A', status: 'available' },
        { id: 2, name: '机器2', model: 'Model B', status: 'booked' }
      ]
      mockAll.mockResolvedValue(mockMachines)

      const res = await request(app).get('/api/admin/machines')

      expect(res.statusCode).toBe(200)
      expect(res.body).toEqual(mockMachines)
      expect(mockAll).toHaveBeenCalledWith(
        expect.stringContaining('SELECT * FROM machines')
      )
    })

    it('数据库出错时应返回 500', async () => {
      mockAll.mockRejectedValue(new Error('DB error'))

      const res = await request(app).get('/api/admin/machines')

      expect(res.statusCode).toBe(500)
      expect(res.body.error).toBe('DB error')
    })
  })

  describe('POST /api/admin/machines', () => {
    it('应成功创建新机器', async () => {
      mockRun.mockResolvedValue({ id: 1, changes: 1 })

      const newMachine = {
        name: '新机器',
        model: 'Model X',
        serial_number: 'SN-001',
        maintenance_cycle_days: 30,
        description: '测试机器'
      }

      const res = await request(app)
        .post('/api/admin/machines')
        .send(newMachine)

      expect(res.statusCode).toBe(200)
      expect(res.body.id).toBe(1)
      expect(res.body.message).toBe('机器创建成功')
      expect(mockRun).toHaveBeenCalled()
    })

    it('未提供 maintenance_cycle_days 时应使用默认值 30', async () => {
      mockRun.mockResolvedValue({ id: 1, changes: 1 })

      const res = await request(app)
        .post('/api/admin/machines')
        .send({
          name: '新机器',
          model: 'Model X',
          serial_number: 'SN-001'
        })

      expect(res.statusCode).toBe(200)
      const callArgs = mockRun.mock.calls[0][1]
      expect(callArgs[3]).toBe(30)
    })

    it('数据库出错时应返回 500', async () => {
      mockRun.mockRejectedValue(new Error('DB error'))

      const res = await request(app)
        .post('/api/admin/machines')
        .send({ name: '测试' })

      expect(res.statusCode).toBe(500)
    })
  })

  describe('PUT /api/admin/machines/:id', () => {
    it('应成功更新机器信息', async () => {
      mockRun.mockResolvedValue({ changes: 1 })

      const res = await request(app)
        .put('/api/admin/machines/1')
        .send({
          name: '更新后的机器',
          model: 'Model B',
          serial_number: 'SN-002',
          status: 'available',
          maintenance_cycle_days: 45,
          description: '更新后的描述'
        })

      expect(res.statusCode).toBe(200)
      expect(res.body.message).toBe('机器更新成功')
    })

    it('数据库出错时应返回 500', async () => {
      mockRun.mockRejectedValue(new Error('DB error'))

      const res = await request(app)
        .put('/api/admin/machines/1')
        .send({ name: '测试' })

      expect(res.statusCode).toBe(500)
    })
  })

  describe('DELETE /api/admin/machines/:id', () => {
    it('应成功删除机器', async () => {
      mockRun.mockResolvedValue({ changes: 1 })

      const res = await request(app).delete('/api/admin/machines/1')

      expect(res.statusCode).toBe(200)
      expect(res.body.message).toBe('机器删除成功')
    })

    it('数据库出错时应返回 500', async () => {
      mockRun.mockRejectedValue(new Error('DB error'))

      const res = await request(app).delete('/api/admin/machines/1')

      expect(res.statusCode).toBe(500)
    })
  })

  describe('GET /api/admin/time-slots', () => {
    it('应返回时段列表', async () => {
      const mockSlots = [
        { id: 1, machine_id: 1, date: '2024-01-01', start_time: '09:00', end_time: '10:00' }
      ]
      mockAll.mockResolvedValue(mockSlots)

      const res = await request(app).get('/api/admin/time-slots')

      expect(res.statusCode).toBe(200)
      expect(res.body).toEqual(mockSlots)
    })

    it('支持按 machine_id 筛选', async () => {
      mockAll.mockResolvedValue([])

      await request(app).get('/api/admin/time-slots?machine_id=1')

      expect(mockAll).toHaveBeenCalled()
      const sql = mockAll.mock.calls[0][0]
      expect(sql).toContain('ts.machine_id = ?')
    })

    it('支持按 date 筛选', async () => {
      mockAll.mockResolvedValue([])

      await request(app).get('/api/admin/time-slots?date=2024-01-01')

      expect(mockAll).toHaveBeenCalled()
      const sql = mockAll.mock.calls[0][0]
      expect(sql).toContain('ts.date = ?')
    })
  })

  describe('POST /api/admin/time-slots', () => {
    it('应成功创建单个时段', async () => {
      mockRun.mockResolvedValue({ id: 1, changes: 1 })

      const res = await request(app)
        .post('/api/admin/time-slots')
        .send({
          machine_id: 1,
          date: '2024-01-01',
          start_time: '09:00',
          end_time: '10:00'
        })

      expect(res.statusCode).toBe(200)
      expect(res.body.message).toBe('时段创建成功')
    })
  })

  describe('POST /api/admin/time-slots/batch', () => {
    it('应批量创建时段', async () => {
      mockRun.mockResolvedValue({ id: 1, changes: 1 })

      const res = await request(app)
        .post('/api/admin/time-slots/batch')
        .send({
          machine_id: 1,
          start_date: '2024-01-01',
          end_date: '2024-01-03',
          slots: [
            { start_time: '09:00', end_time: '10:00' },
            { start_time: '14:00', end_time: '15:00' }
          ]
        })

      expect(res.statusCode).toBe(200)
      expect(res.body.count).toBe(6)
      expect(res.body.message).toBe('批量创建时段成功')
      expect(mockRun).toHaveBeenCalledTimes(6)
    })
  })

  describe('DELETE /api/admin/time-slots/:id', () => {
    it('应成功删除时段', async () => {
      mockRun.mockResolvedValue({ changes: 1 })

      const res = await request(app).delete('/api/admin/time-slots/1')

      expect(res.statusCode).toBe(200)
      expect(res.body.message).toBe('时段删除成功')
    })
  })

  describe('GET /api/admin/rules', () => {
    it('应返回系统规则列表', async () => {
      const mockRules = [
        { id: 1, rule_key: 'max_appointments', rule_value: '10', description: '最大预约数' }
      ]
      mockAll.mockResolvedValue(mockRules)

      const res = await request(app).get('/api/admin/rules')

      expect(res.statusCode).toBe(200)
      expect(res.body).toEqual(mockRules)
    })
  })

  describe('PUT /api/admin/rules/:key', () => {
    it('规则已存在时应更新规则', async () => {
      mockGet.mockResolvedValue({ id: 1 })
      mockRun.mockResolvedValue({ changes: 1 })

      const res = await request(app)
        .put('/api/admin/rules/test_key')
        .send({ rule_value: 'new_value', description: '测试规则' })

      expect(res.statusCode).toBe(200)
      expect(res.body.message).toBe('规则更新成功')
    })

    it('规则不存在时应创建新规则', async () => {
      mockGet.mockResolvedValue(undefined)
      mockRun.mockResolvedValue({ id: 1, changes: 1 })

      const res = await request(app)
        .put('/api/admin/rules/new_key')
        .send({ rule_value: 'value', description: '新规则' })

      expect(res.statusCode).toBe(200)
      expect(res.body.message).toBe('规则更新成功')
    })
  })

  describe('GET /api/admin/users', () => {
    it('应返回用户列表', async () => {
      const mockUsers = [
        { id: 1, username: 'admin', name: '管理员', role: 'admin' }
      ]
      mockAll.mockResolvedValue(mockUsers)

      const res = await request(app).get('/api/admin/users')

      expect(res.statusCode).toBe(200)
      expect(res.body).toEqual(mockUsers)
    })

    it('返回的用户信息不应包含密码', async () => {
      mockAll.mockResolvedValue([{ id: 1, username: 'admin' }])

      const res = await request(app).get('/api/admin/users')

      const sql = mockAll.mock.calls[0][0]
      expect(sql).not.toContain('password')
    })
  })
})
