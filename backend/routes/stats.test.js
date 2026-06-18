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
  requireRole: () => (req, res, next) => next(),
  JWT_SECRET: 'test_secret'
}))

const statsRouter = require('./stats')

describe('统计路由', () => {
  let app

  beforeEach(() => {
    jest.clearAllMocks()
    app = express()
    app.use(express.json())
    app.use('/api/stats', statsRouter)
  })

  describe('GET /api/stats/appointment-trend', () => {
    it('应返回预约趋势数据', async () => {
      const mockData = [
        { date: '2024-01-01', count: 5 },
        { date: '2024-01-02', count: 8 }
      ]
      mockAll.mockResolvedValue(mockData)

      const res = await request(app).get('/api/stats/appointment-trend')

      expect(res.statusCode).toBe(200)
      expect(res.body).toEqual(mockData)
    })

    it('支持自定义天数参数', async () => {
      mockAll.mockResolvedValue([])

      await request(app).get('/api/stats/appointment-trend?days=7')

      expect(mockAll).toHaveBeenCalled()
      const params = mockAll.mock.calls[0][1]
      expect(params[0]).toBe('7')
    })

    it('数据库出错时应返回 500', async () => {
      mockAll.mockRejectedValue(new Error('DB error'))

      const res = await request(app).get('/api/stats/appointment-trend')

      expect(res.statusCode).toBe(500)
    })
  })

  describe('GET /api/stats/machine-utilization', () => {
    it('应返回机器利用率数据', async () => {
      const mockData = [
        { id: 1, name: '机器1', utilization_rate: 75.5 }
      ]
      mockAll.mockResolvedValue(mockData)

      const res = await request(app).get('/api/stats/machine-utilization')

      expect(res.statusCode).toBe(200)
      expect(res.body).toEqual(mockData)
    })
  })

  describe('GET /api/stats/feedback-tags', () => {
    it('应返回反馈标签统计', async () => {
      mockAll.mockResolvedValue([
        { tags: '音质好,体验棒' },
        { tags: '音质好,服务佳' }
      ])

      const res = await request(app).get('/api/stats/feedback-tags')

      expect(res.statusCode).toBe(200)
      expect(Array.isArray(res.body)).toBe(true)
      expect(res.body.length).toBeGreaterThan(0)
    })

    it('空标签数据应返回空数组', async () => {
      mockAll.mockResolvedValue([])

      const res = await request(app).get('/api/stats/feedback-tags')

      expect(res.statusCode).toBe(200)
      expect(res.body).toEqual([])
    })

    it('应按出现次数降序排列', async () => {
      mockAll.mockResolvedValue([
        { tags: 'a,b,c' },
        { tags: 'a,b' },
        { tags: 'a' }
      ])

      const res = await request(app).get('/api/stats/feedback-tags')

      expect(res.statusCode).toBe(200)
      expect(res.body[0].name).toBe('a')
      expect(res.body[0].value).toBe(3)
    })
  })

  describe('GET /api/stats/maintenance-list', () => {
    it('应返回待维护机器列表', async () => {
      const mockData = [
        { id: 1, name: '机器1', maintenance_status: '待维护' }
      ]
      mockAll.mockResolvedValue(mockData)

      const res = await request(app).get('/api/stats/maintenance-list')

      expect(res.statusCode).toBe(200)
      expect(res.body).toEqual(mockData)
    })
  })

  describe('GET /api/stats/frequent-disable', () => {
    it('应返回频繁停用的机器', async () => {
      mockAll.mockResolvedValue([
        { id: 1, name: '机器1', disable_count: 5, reasons: '故障|维护' }
      ])

      const res = await request(app).get('/api/stats/frequent-disable')

      expect(res.statusCode).toBe(200)
      expect(res.body).toBeDefined()
    })

    it('支持自定义天数和阈值参数', async () => {
      mockAll.mockResolvedValue([])

      await request(app).get('/api/stats/frequent-disable?days=15&threshold=2')

      expect(mockAll).toHaveBeenCalled()
      const params = mockAll.mock.calls[0][1]
      expect(params[0]).toBe('15')
      expect(params[1]).toBe('2')
    })
  })

  describe('GET /api/stats/test-runs-failed', () => {
    it('应返回试转失败的机器', async () => {
      mockAll.mockResolvedValue([
        { id: 1, name: '机器1', failed_count: 4 }
      ])

      const res = await request(app).get('/api/stats/test-runs-failed')

      expect(res.statusCode).toBe(200)
      expect(res.body).toBeDefined()
    })
  })

  describe('GET /api/stats/overdue-maintenance', () => {
    it('应返回超期维护的机器', async () => {
      mockAll.mockResolvedValue([
        { id: 1, name: '机器1', days_overdue: 5 }
      ])

      const res = await request(app).get('/api/stats/overdue-maintenance')

      expect(res.statusCode).toBe(200)
      expect(res.body).toBeDefined()
    })
  })

  describe('GET /api/stats/overview', () => {
    it('应返回概览统计数据', async () => {
      mockAll
        .mockResolvedValueOnce([{ count: 10 }])
        .mockResolvedValueOnce([{ count: 8 }])
        .mockResolvedValueOnce([{ count: 15 }])
        .mockResolvedValueOnce([{ count: 2 }])
        .mockResolvedValueOnce([{ count: 1 }])
        .mockResolvedValueOnce([{ count: 3 }])

      const res = await request(app).get('/api/stats/overview')

      expect(res.statusCode).toBe(200)
      expect(res.body.total_machines).toBe(10)
      expect(res.body.active_machines).toBe(8)
      expect(res.body.today_appointments).toBe(15)
      expect(res.body.today_cancelled).toBe(2)
      expect(res.body.today_no_show).toBe(1)
      expect(res.body.pending_maintenance).toBe(3)
    })
  })

  describe('GET /api/stats/machines', () => {
    it('应返回机器列表', async () => {
      const mockMachines = [
        { id: 1, name: '机器1', status: 'available' }
      ]
      mockAll.mockResolvedValue(mockMachines)

      const res = await request(app).get('/api/stats/machines')

      expect(res.statusCode).toBe(200)
      expect(res.body).toEqual(mockMachines)
    })

    it('支持按 status 筛选', async () => {
      mockAll.mockResolvedValue([])

      await request(app).get('/api/stats/machines?status=available')

      const sql = mockAll.mock.calls[0][0]
      expect(sql).toContain('WHERE status = ?')
    })
  })

  describe('GET /api/stats/time-slots/available', () => {
    it('应返回可用时段列表', async () => {
      mockAll.mockResolvedValue([
        { id: 1, start_time: '09:00', is_booked: 0 }
      ])

      const res = await request(app)
        .get('/api/stats/time-slots/available?machine_id=1&date=2024-01-01')

      expect(res.statusCode).toBe(200)
      expect(res.body).toBeDefined()
    })

    it('需要 machine_id 和 date 参数', async () => {
      mockAll.mockResolvedValue([])

      await request(app)
        .get('/api/stats/time-slots/available?machine_id=1&date=2024-01-01')

      const params = mockAll.mock.calls[0][1]
      expect(params.length).toBe(2)
    })
  })
})
