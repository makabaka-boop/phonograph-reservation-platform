const request = require('supertest')
const express = require('express')
const jwt = require('jsonwebtoken')

jest.mock('../database', () => ({
  get: jest.fn(),
  all: jest.fn(),
  run: jest.fn()
}))

const adminRouter = require('../routes/admin')
const { JWT_SECRET } = require('../middleware/auth')
const db = require('../database')

describe('Admin 路由 - 机器管理', () => {
  let app
  let adminToken
  let guideToken

  beforeAll(() => {
    app = express()
    app.use(express.json())

    adminToken = jwt.sign(
      { id: 1, username: 'admin', role: 'admin', name: '管理员' },
      JWT_SECRET,
      { expiresIn: '1h' }
    )

    guideToken = jwt.sign(
      { id: 2, username: 'guide', role: 'guide', name: '讲解员' },
      JWT_SECRET,
      { expiresIn: '1h' }
    )

    app.use('/api/admin', adminRouter)
  })

  beforeEach(() => {
    jest.clearAllMocks()
  })

  describe('权限控制', () => {
    it('未认证用户应该返回 401', async () => {
      const response = await request(app).get('/api/admin/machines')
      expect(response.statusCode).toBe(401)
    })

    it('讲解员角色访问应该返回 403', async () => {
      const response = await request(app)
        .get('/api/admin/machines')
        .set('Authorization', `Bearer ${guideToken}`)

      expect(response.statusCode).toBe(403)
    })

    it('管理员角色可以访问', async () => {
      db.all.mockResolvedValue([])

      const response = await request(app)
        .get('/api/admin/machines')
        .set('Authorization', `Bearer ${adminToken}`)

      expect(response.statusCode).toBe(200)
    })
  })

  describe('GET /api/admin/machines', () => {
    it('应该返回机器列表', async () => {
      const mockMachines = [
        {
          id: 1,
          name: '胜利牌留声机 Model A',
          model: 'Victrola VV-XI',
          serial_number: 'VIC-2024-001',
          status: 'available'
        },
        {
          id: 2,
          name: '哥伦比亚留声机',
          model: 'Columbia Grafonola',
          serial_number: 'COL-2024-002',
          status: 'booked'
        }
      ]
      db.all.mockResolvedValue(mockMachines)

      const response = await request(app)
        .get('/api/admin/machines')
        .set('Authorization', `Bearer ${adminToken}`)

      expect(response.statusCode).toBe(200)
      expect(response.body.length).toBe(2)
      expect(response.body[0].name).toBe('胜利牌留声机 Model A')
    })

    it('空列表返回空数组', async () => {
      db.all.mockResolvedValue([])

      const response = await request(app)
        .get('/api/admin/machines')
        .set('Authorization', `Bearer ${adminToken}`)

      expect(response.statusCode).toBe(200)
      expect(response.body).toEqual([])
    })

    it('数据库错误返回 500', async () => {
      db.all.mockRejectedValue(new Error('数据库错误'))

      const response = await request(app)
        .get('/api/admin/machines')
        .set('Authorization', `Bearer ${adminToken}`)

      expect(response.statusCode).toBe(500)
    })
  })

  describe('POST /api/admin/machines', () => {
    const validMachineData = {
      name: '测试留声机',
      model: 'Test Model',
      serial_number: 'TEST-001',
      maintenance_cycle_days: 30,
      description: '测试用留声机'
    }

    it('成功创建机器返回 200', async () => {
      db.run.mockResolvedValue({ id: 1, changes: 1 })

      const response = await request(app)
        .post('/api/admin/machines')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(validMachineData)

      expect(response.statusCode).toBe(200)
      expect(response.body.id).toBe(1)
      expect(response.body.message).toBe('机器创建成功')
    })

    it('maintenance_cycle_days 为空时默认 30', async () => {
      db.run.mockResolvedValue({ id: 1, changes: 1 })

      const response = await request(app)
        .post('/api/admin/machines')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: '测试留声机',
          model: 'Test Model',
          serial_number: 'TEST-001'
        })

      expect(response.statusCode).toBe(200)
      const params = db.run.mock.calls[0][1]
      expect(params[3]).toBe(30)
    })

    it('数据库错误返回 500', async () => {
      db.run.mockRejectedValue(new Error('插入失败'))

      const response = await request(app)
        .post('/api/admin/machines')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(validMachineData)

      expect(response.statusCode).toBe(500)
    })
  })

  describe('PUT /api/admin/machines/:id', () => {
    it('成功更新机器返回 200', async () => {
      db.run.mockResolvedValue({ changes: 1 })

      const response = await request(app)
        .put('/api/admin/machines/1')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: '更新后的留声机',
          model: 'Updated Model',
          serial_number: 'TEST-001',
          status: 'available',
          maintenance_cycle_days: 45,
          description: '更新后的描述'
        })

      expect(response.statusCode).toBe(200)
      expect(response.body.message).toBe('机器更新成功')
    })

    it('数据库错误返回 500', async () => {
      db.run.mockRejectedValue(new Error('更新失败'))

      const response = await request(app)
        .put('/api/admin/machines/1')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: '测试' })

      expect(response.statusCode).toBe(500)
    })
  })

  describe('DELETE /api/admin/machines/:id', () => {
    it('成功删除机器返回 200', async () => {
      db.run.mockResolvedValue({ changes: 1 })

      const response = await request(app)
        .delete('/api/admin/machines/1')
        .set('Authorization', `Bearer ${adminToken}`)

      expect(response.statusCode).toBe(200)
      expect(response.body.message).toBe('机器删除成功')
    })

    it('数据库错误返回 500', async () => {
      db.run.mockRejectedValue(new Error('删除失败'))

      const response = await request(app)
        .delete('/api/admin/machines/1')
        .set('Authorization', `Bearer ${adminToken}`)

      expect(response.statusCode).toBe(500)
    })
  })

  describe('GET /api/admin/time-slots', () => {
    it('应该返回时段列表', async () => {
      const mockSlots = [
        { id: 1, machine_id: 1, date: '2024-01-15', start_time: '10:00', end_time: '11:00' },
        { id: 2, machine_id: 1, date: '2024-01-15', start_time: '14:00', end_time: '15:00' }
      ]
      db.all.mockResolvedValue(mockSlots)

      const response = await request(app)
        .get('/api/admin/time-slots')
        .set('Authorization', `Bearer ${adminToken}`)

      expect(response.statusCode).toBe(200)
      expect(response.body.length).toBe(2)
    })

    it('支持按 machine_id 筛选', async () => {
      db.all.mockResolvedValue([])

      await request(app)
        .get('/api/admin/time-slots?machine_id=1')
        .set('Authorization', `Bearer ${adminToken}`)

      const sql = db.all.mock.calls[0][0]
      expect(sql).toContain('ts.machine_id = ?')
    })

    it('支持按 date 筛选', async () => {
      db.all.mockResolvedValue([])

      await request(app)
        .get('/api/admin/time-slots?date=2024-01-15')
        .set('Authorization', `Bearer ${adminToken}`)

      const sql = db.all.mock.calls[0][0]
      expect(sql).toContain('ts.date = ?')
    })
  })
})
