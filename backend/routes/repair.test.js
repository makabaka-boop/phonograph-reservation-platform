jest.mock('../database', () => ({
  get: (...args) => mockGet(...args),
  all: (...args) => mockAll(...args),
  run: (...args) => mockRun(...args)
}))

jest.mock('../middleware/auth', () => ({
  authenticate: (req, res, next) => {
    req.user = { id: 1, username: 'repairer', role: 'repair' }
    next()
  },
  requireRole: () => (req, res, next) => next()
}))

const mockGet = jest.fn()
const mockAll = jest.fn()
const mockRun = jest.fn()

const express = require('express')
const request = require('supertest')
const repairRouter = require('./repair')

describe('维修员路由', () => {
  let app

  beforeEach(() => {
    jest.clearAllMocks()
    mockGet.mockImplementation(() => Promise.resolve(null))
    mockRun.mockImplementation(() => Promise.resolve({ id: 1, changes: 1 }))
    mockAll.mockImplementation(() => Promise.resolve([]))
    app = express()
    app.use(express.json())
    app.use('/api/repair', repairRouter)
  })

  describe('GET /api/repair/maintenance', () => {
    it('应返回维护记录列表', async () => {
      const mockRecords = [
        {
          id: 1,
          machine_id: 1,
          machine_name: '留声机1号',
          machine_model: 'Model A',
          repairer_id: 1,
          repairer_name: '张维修',
          type: 'oil',
          result: 'success',
          notes: '正常保养',
          created_at: '2024-01-01 10:00:00'
        }
      ]
      mockAll.mockResolvedValue(mockRecords)

      const res = await request(app).get('/api/repair/maintenance')

      expect(res.statusCode).toBe(200)
      expect(res.body).toHaveLength(1)
      expect(res.body[0].machine_name).toBe('留声机1号')
      expect(res.body[0].repairer_name).toBe('张维修')
    })

    it('应支持按机器ID筛选', async () => {
      mockAll.mockResolvedValue([])

      await request(app).get('/api/repair/maintenance?machine_id=1')

      const sql = mockAll.mock.calls[0][0]
      const params = mockAll.mock.calls[0][1]
      expect(sql).toContain('mr.machine_id = ?')
      expect(params).toContain('1')
    })

    it('应支持按类型筛选', async () => {
      mockAll.mockResolvedValue([])

      await request(app).get('/api/repair/maintenance?type=oil')

      const sql = mockAll.mock.calls[0][0]
      const params = mockAll.mock.calls[0][1]
      expect(sql).toContain('mr.type = ?')
      expect(params).toContain('oil')
    })

    it('应支持按日期范围筛选', async () => {
      mockAll.mockResolvedValue([])

      await request(app).get('/api/repair/maintenance?date_from=2024-01-01&date_to=2024-01-31')

      const sql = mockAll.mock.calls[0][0]
      const params = mockAll.mock.calls[0][1]
      expect(sql).toContain('DATE(mr.created_at) >= ?')
      expect(sql).toContain('DATE(mr.created_at) <= ?')
      expect(params).toContain('2024-01-01')
      expect(params).toContain('2024-01-31')
    })

    it('数据库错误时应返回 500', async () => {
      mockAll.mockRejectedValue(new Error('Database error'))

      const res = await request(app).get('/api/repair/maintenance')

      expect(res.statusCode).toBe(500)
      expect(res.body.error).toBe('Database error')
    })
  })

  describe('POST /api/repair/maintenance', () => {
    it('应成功创建维护记录', async () => {
      mockRun.mockResolvedValue({ id: 1, changes: 1 })

      const res = await request(app)
        .post('/api/repair/maintenance')
        .send({
          machine_id: 1,
          type: 'oil',
          result: 'success',
          notes: '保养完成'
        })

      expect(res.statusCode).toBe(200)
      expect(res.body.id).toBe(1)
      expect(res.body.message).toBe('维护记录创建成功')
    })

    it('停机维护成功时应更新机器状态为待维护', async () => {
      mockRun.mockResolvedValue({ id: 1, changes: 1 })

      await request(app)
        .post('/api/repair/maintenance')
        .send({
          machine_id: 1,
          type: 'shutdown',
          result: 'success',
          notes: '故障停机'
        })

      expect(mockRun).toHaveBeenCalledTimes(2)
      const updateCall = mockRun.mock.calls.find(
        call => typeof call[0] === 'string' && call[0].includes('UPDATE machines')
      )
      expect(updateCall).toBeDefined()
      expect(updateCall[1]).toContain('pending_maintenance')
    })

    it('上油保养成功时应更新机器状态为恢复中', async () => {
      mockRun.mockResolvedValue({ id: 1, changes: 1 })

      await request(app)
        .post('/api/repair/maintenance')
        .send({
          machine_id: 1,
          type: 'oil',
          result: 'success',
          notes: '上油完成'
        })

      const updateCall = mockRun.mock.calls.find(
        call => typeof call[0] === 'string' && call[0].includes('UPDATE machines')
      )
      expect(updateCall).toBeDefined()
      expect(updateCall[1]).toContain('recovering')
    })

    it('复检成功时应更新机器状态为可用', async () => {
      mockRun.mockResolvedValue({ id: 1, changes: 1 })

      await request(app)
        .post('/api/repair/maintenance')
        .send({
          machine_id: 1,
          type: 'recheck',
          result: 'success',
          notes: '复检通过'
        })

      const updateCall = mockRun.mock.calls.find(
        call => typeof call[0] === 'string' && call[0].includes('UPDATE machines')
      )
      expect(updateCall).toBeDefined()
      expect(updateCall[1]).toContain('available')
    })

    it('维护失败时不应更新机器状态', async () => {
      mockRun.mockResolvedValue({ id: 1, changes: 1 })

      await request(app)
        .post('/api/repair/maintenance')
        .send({
          machine_id: 1,
          type: 'test_run',
          result: 'failed',
          notes: '试转失败'
        })

      const updateCalls = mockRun.mock.calls.filter(
        call => typeof call[0] === 'string' && call[0].includes('UPDATE machines')
      )
      expect(updateCalls.length).toBe(0)
    })

    it('数据库错误时应返回 500', async () => {
      mockRun.mockRejectedValue(new Error('Insert failed'))

      const res = await request(app)
        .post('/api/repair/maintenance')
        .send({
          machine_id: 1,
          type: 'oil',
          result: 'success'
        })

      expect(res.statusCode).toBe(500)
      expect(res.body.error).toBe('Insert failed')
    })
  })

  describe('GET /api/repair/machines/need-maintenance', () => {
    it('应返回需要维护的机器列表', async () => {
      const mockMachines = [
        {
          id: 1,
          name: '留声机1号',
          status: 'pending_maintenance',
          days_since_maintenance: 45.5
        }
      ]
      mockAll.mockResolvedValue(mockMachines)

      const res = await request(app).get('/api/repair/machines/need-maintenance')

      expect(res.statusCode).toBe(200)
      expect(res.body).toHaveLength(1)
      expect(res.body[0].days_since_maintenance).toBe(45.5)
    })

    it('数据库错误时应返回 500', async () => {
      mockAll.mockRejectedValue(new Error('Query failed'))

      const res = await request(app).get('/api/repair/machines/need-maintenance')

      expect(res.statusCode).toBe(500)
      expect(res.body.error).toBe('Query failed')
    })
  })

  describe('GET /api/repair/test-runs/failed', () => {
    it('应返回试转失败的机器统计', async () => {
      const mockRecords = [
        {
          id: 1,
          name: '留声机1号',
          model: 'Model A',
          failed_count: 5,
          notes: '异响|卡带|跳针|异响|卡带'
        }
      ]
      mockAll.mockResolvedValue(mockRecords)

      const res = await request(app).get('/api/repair/test-runs/failed')

      expect(res.statusCode).toBe(200)
      expect(res.body).toHaveLength(1)
      expect(res.body[0].failed_count).toBe(5)
    })

    it('应支持指定天数参数', async () => {
      mockAll.mockResolvedValue([])

      await request(app).get('/api/repair/test-runs/failed?days=30')

      const params = mockAll.mock.calls[0][1]
      expect(params).toContain('30')
    })

    it('数据库错误时应返回 500', async () => {
      mockAll.mockRejectedValue(new Error('Query failed'))

      const res = await request(app).get('/api/repair/test-runs/failed')

      expect(res.statusCode).toBe(500)
      expect(res.body.error).toBe('Query failed')
    })
  })
})
