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
    req.user = { id: 2, username: 'guide', role: 'guide', name: '讲解员' }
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

const guideRouter = require('./guide')

describe('讲解员路由', () => {
  let app

  beforeEach(() => {
    jest.clearAllMocks()
    mockGet.mockImplementation(() => Promise.resolve(null))
    mockRun.mockImplementation(() => Promise.resolve({ changes: 0 }))
    mockAll.mockImplementation(() => Promise.resolve([]))
    app = express()
    app.use(express.json())
    app.use('/api/guide', guideRouter)
  })

  describe('GET /api/guide/appointments', () => {
    it('应返回预约列表', async () => {
      const mockAppointments = [
        { id: 1, visitor_name: '张三', status: 'booked', machine_name: '机器1' }
      ]
      mockAll.mockResolvedValue(mockAppointments)

      const res = await request(app).get('/api/guide/appointments')

      expect(res.statusCode).toBe(200)
      expect(res.body).toEqual(mockAppointments)
    })

    it('支持按 date 筛选', async () => {
      mockAll.mockResolvedValue([])

      await request(app).get('/api/guide/appointments?date=2024-01-01')

      const sql = mockAll.mock.calls[0][0]
      expect(sql).toContain('ts.date = ?')
    })

    it('支持按 machine_id 筛选', async () => {
      mockAll.mockResolvedValue([])

      await request(app).get('/api/guide/appointments?machine_id=1')

      const sql = mockAll.mock.calls[0][0]
      expect(sql).toContain('a.machine_id = ?')
    })

    it('支持按 status 筛选', async () => {
      mockAll.mockResolvedValue([])

      await request(app).get('/api/guide/appointments?status=booked')

      const sql = mockAll.mock.calls[0][0]
      expect(sql).toContain('a.status = ?')
    })
  })

  describe('POST /api/guide/appointments', () => {
    it('应成功创建预约', async () => {
      mockGet
        .mockResolvedValueOnce({ status: 'available' })
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ date: '2024-01-01', start_time: '09:00', end_time: '10:00' })
        .mockResolvedValueOnce(null)
      mockRun.mockResolvedValue({ id: 1, changes: 1 })

      const res = await request(app)
        .post('/api/guide/appointments')
        .send({
          machine_id: 1,
          time_slot_id: 1,
          visitor_name: '张三',
          visitor_phone: '13800138000',
          visitor_count: 2
        })

      expect(res.statusCode).toBe(200)
      expect(res.body.message).toBe('预约成功')
      expect(res.body.id).toBe(1)
    })

    it('机器不存在时应返回 400', async () => {
      mockGet.mockResolvedValue(undefined)

      const res = await request(app)
        .post('/api/guide/appointments')
        .send({
          machine_id: 999,
          time_slot_id: 1,
          visitor_name: '张三'
        })

      expect(res.statusCode).toBe(400)
      expect(res.body.error).toContain('机器不存在')
    })

    it('机器已停用或待维护时应返回 400', async () => {
      mockGet.mockResolvedValue({ status: 'disabled' })

      const res = await request(app)
        .post('/api/guide/appointments')
        .send({
          machine_id: 1,
          time_slot_id: 1,
          visitor_name: '张三'
        })

      expect(res.statusCode).toBe(400)
      expect(res.body.error).toContain('不可预约')
    })

    it('时段已被预约时应返回 400', async () => {
      mockGet
        .mockResolvedValueOnce({ status: 'available' })
        .mockResolvedValueOnce({ id: 1 })

      const res = await request(app)
        .post('/api/guide/appointments')
        .send({
          machine_id: 1,
          time_slot_id: 1,
          visitor_name: '张三'
        })

      expect(res.statusCode).toBe(400)
      expect(res.body.error).toContain('该时段已被预约')
    })

    it('visitor_count 未提供时应默认为 1', async () => {
      mockGet
        .mockResolvedValueOnce({ status: 'available' })
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ date: '2024-01-01', start_time: '09:00', end_time: '10:00' })
        .mockResolvedValueOnce(null)
      mockRun.mockResolvedValue({ id: 1, changes: 1 })

      const res = await request(app)
        .post('/api/guide/appointments')
        .send({
          machine_id: 1,
          time_slot_id: 1,
          visitor_name: '张三'
        })

      expect(res.statusCode).toBe(200)
      const params = mockRun.mock.calls[0][1]
      expect(params[4]).toBe(1)
    })
  })

  describe('PUT /api/guide/appointments/:id/checkin', () => {
    it('应成功登记到场', async () => {
      mockGet.mockResolvedValue({ id: 1, machine_id: 1, status: 'booked' })
      mockRun.mockResolvedValue({ changes: 1 })

      const res = await request(app).put('/api/guide/appointments/1/checkin')

      expect(res.statusCode).toBe(200)
      expect(res.body.message).toBe('到场登记成功')
    })

    it('预约不存在时应返回 404', async () => {
      mockGet.mockResolvedValue(undefined)

      const res = await request(app).put('/api/guide/appointments/999/checkin')

      expect(res.statusCode).toBe(404)
      expect(res.body.error).toBe('预约不存在')
    })
  })

  describe('PUT /api/guide/appointments/:id/complete', () => {
    it('应成功完成体验', async () => {
      let callCount = 0
      mockGet.mockImplementation(() => {
        callCount++
        if (callCount === 1) {
          return Promise.resolve({ id: 1, machine_id: 1, status: 'checked_in' })
        }
        return Promise.resolve(null)
      })
      mockRun.mockResolvedValue({ changes: 1 })

      const res = await request(app)
        .put('/api/guide/appointments/1/complete')
        .send({ audio_clip: 'http://example.com/audio.mp3' })

      expect(res.statusCode).toBe(200)
      expect(res.body.message).toBe('体验完成')
    })

    it('预约不存在时应返回 404', async () => {
      mockGet.mockImplementation(() => Promise.resolve(undefined))
      mockRun.mockResolvedValue({ changes: 1 })

      const res = await request(app)
        .put('/api/guide/appointments/999/complete')
        .send({})

      expect(res.statusCode).toBe(404)
      expect(res.body.error).toBe('预约不存在')
    })
  })

  describe('PUT /api/guide/appointments/:id/cancel', () => {
    it('应成功取消预约', async () => {
      const futureDate = new Date()
      futureDate.setDate(futureDate.getDate() + 1)
      const dateStr = futureDate.toISOString().split('T')[0]

      let callCount = 0
      mockGet.mockImplementation(() => {
        callCount++
        if (callCount === 1) {
          return Promise.resolve({
            id: 1,
            machine_id: 1,
            status: 'booked',
            date: dateStr,
            start_time: '10:00'
          })
        }
        return Promise.resolve(null)
      })
      mockRun.mockResolvedValue({ changes: 1 })

      const res = await request(app)
        .put('/api/guide/appointments/1/cancel')
        .send({ cancel_reason: '临时有事' })

      expect(res.statusCode).toBe(200)
      expect(res.body.message).toBe('预约已取消')
    })

    it('预约不存在时应返回 404', async () => {
      mockGet.mockImplementation(() => Promise.resolve(undefined))

      const res = await request(app)
        .put('/api/guide/appointments/999/cancel')
        .send({ cancel_reason: '原因' })

      expect(res.statusCode).toBe(404)
      expect(res.body.error).toBe('预约不存在')
    })

    it('状态不是 booked 时应返回 400', async () => {
      mockGet.mockImplementation(() => 
        Promise.resolve({
          id: 1,
          status: 'checked_in',
          date: '2099-01-01',
          start_time: '10:00'
        })
      )

      const res = await request(app)
        .put('/api/guide/appointments/1/cancel')
        .send({ cancel_reason: '原因' })

      expect(res.statusCode).toBe(400)
      expect(res.body.error).toContain('只能取消')
    })

    it('预约已过开始时间时应返回 400', async () => {
      const pastDate = new Date()
      pastDate.setHours(pastDate.getHours() - 1)
      const dateStr = pastDate.toISOString().split('T')[0]
      const timeStr = pastDate.toTimeString().slice(0, 5)

      mockGet.mockImplementation(() =>
        Promise.resolve({
          id: 1,
          status: 'booked',
          date: dateStr,
          start_time: timeStr
        })
      )

      const res = await request(app)
        .put('/api/guide/appointments/1/cancel')
        .send({ cancel_reason: '原因' })

      expect(res.statusCode).toBe(400)
      expect(res.body.error).toContain('不可取消')
    })

    it('未填写取消原因时应返回 400', async () => {
      const futureDate = new Date()
      futureDate.setDate(futureDate.getDate() + 1)
      const dateStr = futureDate.toISOString().split('T')[0]

      mockGet.mockImplementation(() =>
        Promise.resolve({
          id: 1,
          status: 'booked',
          date: dateStr,
          start_time: '10:00'
        })
      )

      const res = await request(app)
        .put('/api/guide/appointments/1/cancel')
        .send({ cancel_reason: '' })

      expect(res.statusCode).toBe(400)
      expect(res.body.error).toContain('请填写取消原因')
    })
  })

  describe('POST /api/guide/feedback', () => {
    it('应成功提交反馈', async () => {
      mockRun.mockResolvedValue({ id: 1, changes: 1 })

      const res = await request(app)
        .post('/api/guide/feedback')
        .send({
          machine_id: 1,
          appointment_id: 1,
          rating: 5,
          tags: '音质好,体验棒',
          comment: '非常满意',
          visitor_name: '张三'
        })

      expect(res.statusCode).toBe(200)
      expect(res.body.message).toBe('反馈提交成功')
    })
  })

  describe('GET /api/guide/feedback', () => {
    it('应返回反馈列表', async () => {
      const mockFeedback = [
        { id: 1, rating: 5, comment: '很好', machine_name: '机器1' }
      ]
      mockAll.mockResolvedValue(mockFeedback)

      const res = await request(app).get('/api/guide/feedback')

      expect(res.statusCode).toBe(200)
      expect(res.body).toEqual(mockFeedback)
    })

    it('支持按 machine_id 筛选', async () => {
      mockAll.mockResolvedValue([])

      await request(app).get('/api/guide/feedback?machine_id=1')

      const sql = mockAll.mock.calls[0][0]
      expect(sql).toContain('f.machine_id = ?')
    })
  })

  describe('POST /api/guide/machines/:id/disable', () => {
    it('应成功停用机器', async () => {
      mockRun.mockResolvedValue({ changes: 1 })

      const res = await request(app)
        .post('/api/guide/machines/1/disable')
        .send({ reason: '设备故障' })

      expect(res.statusCode).toBe(200)
      expect(res.body.message).toBe('机器已临时停用')
    })
  })

  describe('POST /api/guide/machines/:id/enable', () => {
    it('应成功恢复机器使用', async () => {
      mockRun.mockResolvedValue({ changes: 1 })

      const res = await request(app).post('/api/guide/machines/1/enable')

      expect(res.statusCode).toBe(200)
      expect(res.body.message).toBe('机器已恢复使用')
    })
  })
})
