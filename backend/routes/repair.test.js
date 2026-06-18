const request = require('supertest')
const express = require('express')
const jwt = require('jsonwebtoken')

jest.mock('../database', () => ({
  get: jest.fn(),
  all: jest.fn(),
  run: jest.fn()
}))

const repairRouter = require('../routes/repair')
const { JWT_SECRET } = require('../middleware/auth')
const db = require('../database')

describe('Repair 路由 - 维护管理', () => {
  let app
  let repairToken
  let adminToken
  let guideToken

  beforeAll(() => {
    app = express()
    app.use(express.json())

    repairToken = jwt.sign(
      { id: 3, username: 'repair', role: 'repair', name: '修护师老李' },
      JWT_SECRET,
      { expiresIn: '1h' }
    )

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

    app.use('/api/repair', repairRouter)
  })

  beforeEach(() => {
    jest.clearAllMocks()
  })

  describe('权限控制', () => {
    it('未认证用户应该返回 401', async () => {
      const response = await request(app).get('/api/repair/maintenance')
      expect(response.statusCode).toBe(401)
    })

    it('讲解员角色访问应该返回 403', async () => {
      const response = await request(app)
        .get('/api/repair/maintenance')
        .set('Authorization', `Bearer ${guideToken}`)

      expect(response.statusCode).toBe(403)
    })

    it('修护员角色可以访问', async () => {
      db.all.mockResolvedValue([])

      const response = await request(app)
        .get('/api/repair/maintenance')
        .set('Authorization', `Bearer ${repairToken}`)

      expect(response.statusCode).toBe(200)
    })

    it('管理员角色可以访问', async () => {
      db.all.mockResolvedValue([])

      const response = await request(app)
        .get('/api/repair/maintenance')
        .set('Authorization', `Bearer ${adminToken}`)

      expect(response.statusCode).toBe(200)
    })
  })

  describe('GET /api/repair/maintenance', () => {
    it('应该返回维护记录列表', async () => {
      const mockRecords = [
        {
          id: 1,
          machine_id: 1,
          machine_name: '胜利牌留声机',
          type: 'test_run',
          result: 'success',
          repairer_name: '修护师老李'
        },
        {
          id: 2,
          machine_id: 2,
          machine_name: '哥伦比亚留声机',
          type: 'oil',
          result: 'success',
          repairer_name: '修护师老李'
        }
      ]
      db.all.mockResolvedValue(mockRecords)

      const response = await request(app)
        .get('/api/repair/maintenance')
        .set('Authorization', `Bearer ${repairToken}`)

      expect(response.statusCode).toBe(200)
      expect(response.body.length).toBe(2)
    })

    it('支持按 machine_id 筛选', async () => {
      db.all.mockResolvedValue([])

      await request(app)
        .get('/api/repair/maintenance?machine_id=1')
        .set('Authorization', `Bearer ${repairToken}`)

      const sql = db.all.mock.calls[0][0]
      expect(sql).toContain('mr.machine_id = ?')
    })

    it('支持按 type 筛选', async () => {
      db.all.mockResolvedValue([])

      await request(app)
        .get('/api/repair/maintenance?type=test_run')
        .set('Authorization', `Bearer ${repairToken}`)

      const sql = db.all.mock.calls[0][0]
      expect(sql).toContain('mr.type = ?')
    })

    it('支持按日期范围筛选', async () => {
      db.all.mockResolvedValue([])

      await request(app)
        .get('/api/repair/maintenance?date_from=2024-01-01&date_to=2024-01-31')
        .set('Authorization', `Bearer ${repairToken}`)

      const sql = db.all.mock.calls[0][0]
      expect(sql).toContain('DATE(mr.created_at) >= ?')
      expect(sql).toContain('DATE(mr.created_at) <= ?')
    })

    it('空列表返回空数组', async () => {
      db.all.mockResolvedValue([])

      const response = await request(app)
        .get('/api/repair/maintenance')
        .set('Authorization', `Bearer ${repairToken}`)

      expect(response.statusCode).toBe(200)
      expect(response.body).toEqual([])
    })
  })

  describe('POST /api/repair/maintenance', () => {
    const validRecordData = {
      machine_id: 1,
      type: 'test_run',
      result: 'success',
      notes: '测试运行正常'
    }

    it('成功创建维护记录返回 200', async () => {
      db.run.mockResolvedValue({ id: 1, changes: 1 })

      const response = await request(app)
        .post('/api/repair/maintenance')
        .set('Authorization', `Bearer ${repairToken}`)
        .send(validRecordData)

      expect(response.statusCode).toBe(200)
      expect(response.body.id).toBe(1)
      expect(response.body.message).toBe('维护记录创建成功')
    })

    it('应该记录当前用户为修护人', async () => {
      db.run.mockResolvedValue({ id: 1, changes: 1 })

      await request(app)
        .post('/api/repair/maintenance')
        .set('Authorization', `Bearer ${repairToken}`)
        .send(validRecordData)

      const params = db.run.mock.calls[0][1]
      expect(params[1]).toBe(3)
    })

    it('shutdown + success 应该更新机器状态为 pending_maintenance', async () => {
      db.run
        .mockResolvedValueOnce({ id: 1, changes: 1 })
        .mockResolvedValueOnce({ changes: 1 })

      await request(app)
        .post('/api/repair/maintenance')
        .set('Authorization', `Bearer ${repairToken}`)
        .send({
          machine_id: 1,
          type: 'shutdown',
          result: 'success',
          notes: '需要维修'
        })

      expect(db.run).toHaveBeenCalledTimes(2)
      const updateCall = db.run.mock.calls[1]
      expect(updateCall[1][0]).toBe('pending_maintenance')
    })

    it('oil + success 应该更新机器状态为 recovering', async () => {
      db.run
        .mockResolvedValueOnce({ id: 1, changes: 1 })
        .mockResolvedValueOnce({ changes: 1 })

      await request(app)
        .post('/api/repair/maintenance')
        .set('Authorization', `Bearer ${repairToken}`)
        .send({
          machine_id: 1,
          type: 'oil',
          result: 'success',
          notes: '已上油'
        })

      expect(db.run).toHaveBeenCalledTimes(2)
      const updateCall = db.run.mock.calls[1]
      expect(updateCall[1][0]).toBe('recovering')
    })

    it('recheck + success 应该更新机器状态为 available', async () => {
      db.run
        .mockResolvedValueOnce({ id: 1, changes: 1 })
        .mockResolvedValueOnce({ changes: 1 })

      await request(app)
        .post('/api/repair/maintenance')
        .set('Authorization', `Bearer ${repairToken}`)
        .send({
          machine_id: 1,
          type: 'recheck',
          result: 'success',
          notes: '复检通过'
        })

      expect(db.run).toHaveBeenCalledTimes(2)
      const updateCall = db.run.mock.calls[1]
      expect(updateCall[1][0]).toBe('available')
    })

    it('result 为 failed 时不更新机器状态', async () => {
      db.run.mockResolvedValue({ id: 1, changes: 1 })

      await request(app)
        .post('/api/repair/maintenance')
        .set('Authorization', `Bearer ${repairToken}`)
        .send({
          machine_id: 1,
          type: 'test_run',
          result: 'failed',
          notes: '测试失败'
        })

      expect(db.run).toHaveBeenCalledTimes(1)
    })

    it('数据库错误返回 500', async () => {
      db.run.mockRejectedValue(new Error('插入失败'))

      const response = await request(app)
        .post('/api/repair/maintenance')
        .set('Authorization', `Bearer ${repairToken}`)
        .send(validRecordData)

      expect(response.statusCode).toBe(500)
    })
  })

  describe('GET /api/repair/machines/need-maintenance', () => {
    it('应该返回需要维护的机器列表', async () => {
      const mockMachines = [
        { id: 1, name: '留声机A', days_since_maintenance: 45 },
        { id: 2, name: '留声机B', days_since_maintenance: 60 }
      ]
      db.all.mockResolvedValue(mockMachines)

      const response = await request(app)
        .get('/api/repair/machines/need-maintenance')
        .set('Authorization', `Bearer ${repairToken}`)

      expect(response.statusCode).toBe(200)
      expect(response.body.length).toBe(2)
    })

    it('数据库错误返回 500', async () => {
      db.all.mockRejectedValue(new Error('查询失败'))

      const response = await request(app)
        .get('/api/repair/machines/need-maintenance')
        .set('Authorization', `Bearer ${repairToken}`)

      expect(response.statusCode).toBe(500)
    })
  })

  describe('GET /api/repair/test-runs/failed', () => {
    it('应该返回试转失败次数达标的机器', async () => {
      const mockRecords = [
        { id: 1, name: '留声机A', failed_count: 5 },
        { id: 2, name: '留声机B', failed_count: 3 }
      ]
      db.all.mockResolvedValue(mockRecords)

      const response = await request(app)
        .get('/api/repair/test-runs/failed?days=7')
        .set('Authorization', `Bearer ${repairToken}`)

      expect(response.statusCode).toBe(200)
      expect(response.body.length).toBe(2)
    })

    it('支持 days 参数', async () => {
      db.all.mockResolvedValue([])

      await request(app)
        .get('/api/repair/test-runs/failed?days=30')
        .set('Authorization', `Bearer ${repairToken}`)

      const params = db.all.mock.calls[0][1]
      expect(params[0]).toBe('30')
    })

    it('空列表返回空数组', async () => {
      db.all.mockResolvedValue([])

      const response = await request(app)
        .get('/api/repair/test-runs/failed')
        .set('Authorization', `Bearer ${repairToken}`)

      expect(response.statusCode).toBe(200)
      expect(response.body).toEqual([])
    })
  })
})
