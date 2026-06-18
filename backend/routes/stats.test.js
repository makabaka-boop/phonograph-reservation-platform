const request = require('supertest')
const express = require('express')
const jwt = require('jsonwebtoken')

jest.mock('../database', () => ({
  get: jest.fn(),
  all: jest.fn(),
  run: jest.fn()
}))

const statsRouter = require('../routes/stats')
const { JWT_SECRET } = require('../middleware/auth')
const db = require('../database')

describe('Stats 路由 - 统计分析', () => {
  let app
  let userToken

  beforeAll(() => {
    app = express()
    app.use(express.json())

    userToken = jwt.sign(
      { id: 2, username: 'guide', role: 'guide', name: '讲解员' },
      JWT_SECRET,
      { expiresIn: '1h' }
    )

    app.use('/api/stats', statsRouter)
  })

  beforeEach(() => {
    jest.clearAllMocks()
  })

  describe('权限控制', () => {
    it('未认证用户应该返回 401', async () => {
      const response = await request(app).get('/api/stats/overview')
      expect(response.statusCode).toBe(401)
    })

    it('已认证用户可以访问', async () => {
      db.all.mockResolvedValue([{ count: 0 }])

      const response = await request(app)
        .get('/api/stats/overview')
        .set('Authorization', `Bearer ${userToken}`)

      expect(response.statusCode).toBe(200)
    })
  })

  describe('GET /api/stats/overview', () => {
    it('应该返回概览统计数据', async () => {
      db.all
        .mockResolvedValueOnce([{ count: 10 }])
        .mockResolvedValueOnce([{ count: 7 }])
        .mockResolvedValueOnce([{ count: 15 }])
        .mockResolvedValueOnce([{ count: 2 }])
        .mockResolvedValueOnce([{ count: 1 }])
        .mockResolvedValueOnce([{ count: 3 }])

      const response = await request(app)
        .get('/api/stats/overview')
        .set('Authorization', `Bearer ${userToken}`)

      expect(response.statusCode).toBe(200)
      expect(response.body.total_machines).toBe(10)
      expect(response.body.active_machines).toBe(7)
      expect(response.body.today_appointments).toBe(15)
      expect(response.body.today_cancelled).toBe(2)
      expect(response.body.today_no_show).toBe(1)
      expect(response.body.pending_maintenance).toBe(3)
    })

    it('所有计数为 0 时返回正确数据', async () => {
      db.all.mockResolvedValue([{ count: 0 }])

      const response = await request(app)
        .get('/api/stats/overview')
        .set('Authorization', `Bearer ${userToken}`)

      expect(response.statusCode).toBe(200)
      expect(response.body.total_machines).toBe(0)
    })

    it('数据库错误返回 500', async () => {
      db.all.mockRejectedValue(new Error('查询失败'))

      const response = await request(app)
        .get('/api/stats/overview')
        .set('Authorization', `Bearer ${userToken}`)

      expect(response.statusCode).toBe(500)
    })
  })

  describe('GET /api/stats/appointment-trend', () => {
    it('应该返回预约趋势数据', async () => {
      const mockData = [
        { date: '2024-01-01', count: 5 },
        { date: '2024-01-02', count: 8 },
        { date: '2024-01-03', count: 3 }
      ]
      db.all.mockResolvedValue(mockData)

      const response = await request(app)
        .get('/api/stats/appointment-trend')
        .set('Authorization', `Bearer ${userToken}`)

      expect(response.statusCode).toBe(200)
      expect(Array.isArray(response.body)).toBe(true)
      expect(response.body.length).toBe(3)
      expect(response.body[0].date).toBe('2024-01-01')
    })

    it('支持 days 参数', async () => {
      db.all.mockResolvedValue([])

      await request(app)
        .get('/api/stats/appointment-trend?days=7')
        .set('Authorization', `Bearer ${userToken}`)

      const params = db.all.mock.calls[0][1]
      expect(params[0]).toBe('7')
    })

    it('默认 days 为 30', async () => {
      db.all.mockResolvedValue([])

      await request(app)
        .get('/api/stats/appointment-trend')
        .set('Authorization', `Bearer ${userToken}`)

      const params = db.all.mock.calls[0][1]
      expect(params[0]).toBe(30)
    })

    it('空数据返回空数组', async () => {
      db.all.mockResolvedValue([])

      const response = await request(app)
        .get('/api/stats/appointment-trend')
        .set('Authorization', `Bearer ${userToken}`)

      expect(response.statusCode).toBe(200)
      expect(response.body).toEqual([])
    })
  })

  describe('GET /api/stats/machine-utilization', () => {
    it('应该返回机器利用率数据', async () => {
      const mockData = [
        { id: 1, name: '留声机A', utilization_rate: 75.5 },
        { id: 2, name: '留声机B', utilization_rate: 50.0 }
      ]
      db.all.mockResolvedValue(mockData)

      const response = await request(app)
        .get('/api/stats/machine-utilization')
        .set('Authorization', `Bearer ${userToken}`)

      expect(response.statusCode).toBe(200)
      expect(response.body.length).toBe(2)
    })

    it('数据库错误返回 500', async () => {
      db.all.mockRejectedValue(new Error('查询失败'))

      const response = await request(app)
        .get('/api/stats/machine-utilization')
        .set('Authorization', `Bearer ${userToken}`)

      expect(response.statusCode).toBe(500)
    })
  })

  describe('GET /api/stats/feedback-tags', () => {
    it('应该返回标签统计数据', async () => {
      const mockFeedback = [
        { tags: '音质好,体验佳' },
        { tags: '音质好,服务棒' },
        { tags: '体验佳,值得再来' }
      ]
      db.all.mockResolvedValue(mockFeedback)

      const response = await request(app)
        .get('/api/stats/feedback-tags')
        .set('Authorization', `Bearer ${userToken}`)

      expect(response.statusCode).toBe(200)
      expect(Array.isArray(response.body)).toBe(true)
      
      const tagMap = {}
      response.body.forEach(item => {
        tagMap[item.name] = item.value
      })
      expect(tagMap['音质好']).toBe(2)
      expect(tagMap['体验佳']).toBe(2)
      expect(tagMap['服务棒']).toBe(1)
    })

    it('空反馈数据返回空数组', async () => {
      db.all.mockResolvedValue([])

      const response = await request(app)
        .get('/api/stats/feedback-tags')
        .set('Authorization', `Bearer ${userToken}`)

      expect(response.statusCode).toBe(200)
      expect(response.body).toEqual([])
    })

    it('标签为空字符串时忽略', async () => {
      db.all.mockResolvedValue([{ tags: '' }, { tags: '音质好' }])

      const response = await request(app)
        .get('/api/stats/feedback-tags')
        .set('Authorization', `Bearer ${userToken}`)

      expect(response.statusCode).toBe(200)
      expect(response.body.length).toBe(1)
    })

    it('结果应该按出现次数降序排列', async () => {
      db.all.mockResolvedValue([
        { tags: 'A,B,C' },
        { tags: 'A,B' },
        { tags: 'A' }
      ])

      const response = await request(app)
        .get('/api/stats/feedback-tags')
        .set('Authorization', `Bearer ${userToken}`)

      expect(response.body[0].name).toBe('A')
      expect(response.body[0].value).toBe(3)
      expect(response.body[1].name).toBe('B')
      expect(response.body[1].value).toBe(2)
      expect(response.body[2].name).toBe('C')
      expect(response.body[2].value).toBe(1)
    })
  })

  describe('GET /api/stats/overdue-maintenance', () => {
    it('应该返回超期维护的机器列表', async () => {
      const mockData = [
        { id: 1, name: '留声机A', days_overdue: 15 },
        { id: 2, name: '留声机B', days_overdue: 10 }
      ]
      db.all.mockResolvedValue(mockData)

      const response = await request(app)
        .get('/api/stats/overdue-maintenance')
        .set('Authorization', `Bearer ${userToken}`)

      expect(response.statusCode).toBe(200)
      expect(response.body.length).toBe(2)
    })

    it('空列表返回空数组', async () => {
      db.all.mockResolvedValue([])

      const response = await request(app)
        .get('/api/stats/overdue-maintenance')
        .set('Authorization', `Bearer ${userToken}`)

      expect(response.statusCode).toBe(200)
      expect(response.body).toEqual([])
    })
  })

  describe('GET /api/stats/machines', () => {
    it('应该返回机器列表', async () => {
      const mockMachines = [
        { id: 1, name: '留声机A', status: 'available' },
        { id: 2, name: '留声机B', status: 'booked' }
      ]
      db.all.mockResolvedValue(mockMachines)

      const response = await request(app)
        .get('/api/stats/machines')
        .set('Authorization', `Bearer ${userToken}`)

      expect(response.statusCode).toBe(200)
      expect(response.body.length).toBe(2)
    })

    it('支持按 status 筛选', async () => {
      db.all.mockResolvedValue([])

      await request(app)
        .get('/api/stats/machines?status=available')
        .set('Authorization', `Bearer ${userToken}`)

      const sql = db.all.mock.calls[0][0]
      expect(sql).toContain('WHERE status = ?')
    })
  })
})
