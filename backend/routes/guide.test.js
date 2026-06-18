const request = require('supertest')
const express = require('express')
const jwt = require('jsonwebtoken')

jest.mock('../database', () => ({
  get: jest.fn(),
  all: jest.fn(),
  run: jest.fn()
}))

const guideRouter = require('../routes/guide')
const { JWT_SECRET } = require('../middleware/auth')
const db = require('../database')

describe('Guide 路由 - 预约管理', () => {
  let app
  let guideToken
  let adminToken

  beforeAll(() => {
    app = express()
    app.use(express.json())

    guideToken = jwt.sign(
      { id: 2, username: 'guide', role: 'guide', name: '讲解员小王' },
      JWT_SECRET,
      { expiresIn: '1h' }
    )

    adminToken = jwt.sign(
      { id: 1, username: 'admin', role: 'admin', name: '管理员' },
      JWT_SECRET,
      { expiresIn: '1h' }
    )

    app.use('/api/guide', guideRouter)
  })

  beforeEach(() => {
    jest.clearAllMocks()
  })

  describe('权限控制', () => {
    it('未认证用户访问应该返回 401', async () => {
      const response = await request(app).get('/api/guide/appointments')
      expect(response.statusCode).toBe(401)
    })

    it('修护员角色访问应该返回 403', async () => {
      const repairToken = jwt.sign(
        { id: 3, username: 'repair', role: 'repair', name: '修护师老李' },
        JWT_SECRET,
        { expiresIn: '1h' }
      )

      const response = await request(app)
        .get('/api/guide/appointments')
        .set('Authorization', `Bearer ${repairToken}`)

      expect(response.statusCode).toBe(403)
      expect(response.body.error).toBe('权限不足')
    })

    it('讲解员角色可以访问', async () => {
      db.all.mockResolvedValue([])

      const response = await request(app)
        .get('/api/guide/appointments')
        .set('Authorization', `Bearer ${guideToken}`)

      expect(response.statusCode).toBe(200)
    })

    it('管理员角色可以访问', async () => {
      db.all.mockResolvedValue([])

      const response = await request(app)
        .get('/api/guide/appointments')
        .set('Authorization', `Bearer ${adminToken}`)

      expect(response.statusCode).toBe(200)
    })
  })

  describe('GET /api/guide/appointments', () => {
    it('应该返回预约列表', async () => {
      const mockAppointments = [
        {
          id: 1,
          machine_id: 1,
          machine_name: '胜利牌留声机 Model A',
          visitor_name: '张三',
          status: 'booked',
          date: '2024-01-15',
          start_time: '10:00',
          end_time: '11:00'
        },
        {
          id: 2,
          machine_id: 2,
          machine_name: '哥伦比亚留声机',
          visitor_name: '李四',
          status: 'checked_in',
          date: '2024-01-15',
          start_time: '14:00',
          end_time: '15:00'
        }
      ]
      db.all.mockResolvedValue(mockAppointments)

      const response = await request(app)
        .get('/api/guide/appointments')
        .set('Authorization', `Bearer ${guideToken}`)

      expect(response.statusCode).toBe(200)
      expect(Array.isArray(response.body)).toBe(true)
      expect(response.body.length).toBe(2)
      expect(response.body[0].visitor_name).toBe('张三')
    })

    it('应该支持按日期筛选', async () => {
      db.all.mockResolvedValue([])

      await request(app)
        .get('/api/guide/appointments?date=2024-01-15')
        .set('Authorization', `Bearer ${guideToken}`)

      expect(db.all).toHaveBeenCalled()
      const sql = db.all.mock.calls[0][0]
      expect(sql).toContain('ts.date = ?')
    })

    it('应该支持按机器筛选', async () => {
      db.all.mockResolvedValue([])

      await request(app)
        .get('/api/guide/appointments?machine_id=1')
        .set('Authorization', `Bearer ${guideToken}`)

      expect(db.all).toHaveBeenCalled()
      const sql = db.all.mock.calls[0][0]
      expect(sql).toContain('a.machine_id = ?')
    })

    it('应该支持按状态筛选', async () => {
      db.all.mockResolvedValue([])

      await request(app)
        .get('/api/guide/appointments?status=booked')
        .set('Authorization', `Bearer ${guideToken}`)

      expect(db.all).toHaveBeenCalled()
      const sql = db.all.mock.calls[0][0]
      expect(sql).toContain('a.status = ?')
    })

    it('空列表应该返回空数组', async () => {
      db.all.mockResolvedValue([])

      const response = await request(app)
        .get('/api/guide/appointments')
        .set('Authorization', `Bearer ${guideToken}`)

      expect(response.statusCode).toBe(200)
      expect(response.body).toEqual([])
    })

    it('数据库出错时应该返回 500', async () => {
      db.all.mockRejectedValue(new Error('查询失败'))

      const response = await request(app)
        .get('/api/guide/appointments')
        .set('Authorization', `Bearer ${guideToken}`)

      expect(response.statusCode).toBe(500)
      expect(response.body.error).toBe('查询失败')
    })
  })

  describe('POST /api/guide/appointments - 创建预约', () => {
    const validAppointmentData = {
      machine_id: 1,
      time_slot_id: 1,
      visitor_name: '张三',
      visitor_phone: '13800138000',
      visitor_count: 2
    }

    it('成功创建预约应该返回 200', async () => {
      db.get
        .mockResolvedValueOnce({ status: 'available' })
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ date: '2024-01-15', start_time: '10:00', end_time: '11:00' })
        .mockResolvedValueOnce(null)
      db.run
        .mockResolvedValueOnce({ id: 1, changes: 1 })
        .mockResolvedValueOnce({ changes: 1 })

      const response = await request(app)
        .post('/api/guide/appointments')
        .set('Authorization', `Bearer ${guideToken}`)
        .send(validAppointmentData)

      expect(response.statusCode).toBe(200)
      expect(response.body.id).toBe(1)
      expect(response.body.message).toBe('预约成功')
    })

    it('机器不存在时应该返回 400', async () => {
      db.get.mockResolvedValueOnce(null)

      const response = await request(app)
        .post('/api/guide/appointments')
        .set('Authorization', `Bearer ${guideToken}`)
        .send(validAppointmentData)

      expect(response.statusCode).toBe(400)
      expect(response.body.error).toBe('机器不存在')
    })

    it('机器状态为 disabled 时不可预约', async () => {
      db.get.mockResolvedValueOnce({ status: 'disabled' })

      const response = await request(app)
        .post('/api/guide/appointments')
        .set('Authorization', `Bearer ${guideToken}`)
        .send(validAppointmentData)

      expect(response.statusCode).toBe(400)
      expect(response.body.error).toContain('不可预约')
    })

    it('机器状态为 pending_maintenance 时不可预约', async () => {
      db.get.mockResolvedValueOnce({ status: 'pending_maintenance' })

      const response = await request(app)
        .post('/api/guide/appointments')
        .set('Authorization', `Bearer ${guideToken}`)
        .send(validAppointmentData)

      expect(response.statusCode).toBe(400)
      expect(response.body.error).toContain('不可预约')
    })

    it('该时段已被预约时应该返回 400', async () => {
      db.get
        .mockResolvedValueOnce({ status: 'available' })
        .mockResolvedValueOnce({ id: 99 })

      const response = await request(app)
        .post('/api/guide/appointments')
        .set('Authorization', `Bearer ${guideToken}`)
        .send(validAppointmentData)

      expect(response.statusCode).toBe(400)
      expect(response.body.error).toBe('该时段已被预约')
    })

    it('存在时间重叠时应该返回 400', async () => {
      db.get
        .mockResolvedValueOnce({ status: 'available' })
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ date: '2024-01-15', start_time: '10:00', end_time: '11:00' })
        .mockResolvedValueOnce({ id: 99 })

      const response = await request(app)
        .post('/api/guide/appointments')
        .set('Authorization', `Bearer ${guideToken}`)
        .send(validAppointmentData)

      expect(response.statusCode).toBe(400)
      expect(response.body.error).toContain('时间重叠')
    })

    it('visitor_count 为空时应该默认 1', async () => {
      db.get
        .mockResolvedValueOnce({ status: 'available' })
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ date: '2024-01-15', start_time: '10:00', end_time: '11:00' })
        .mockResolvedValueOnce(null)
      db.run
        .mockResolvedValueOnce({ id: 1, changes: 1 })
        .mockResolvedValueOnce({ changes: 1 })

      const response = await request(app)
        .post('/api/guide/appointments')
        .set('Authorization', `Bearer ${guideToken}`)
        .send({
          machine_id: 1,
          time_slot_id: 1,
          visitor_name: '张三'
        })

      expect(response.statusCode).toBe(200)
      expect(db.run).toHaveBeenCalled()
      const params = db.run.mock.calls[0][1]
      expect(params[4]).toBe(1)
    })

    it('数据库出错时应该返回 500', async () => {
      db.get.mockRejectedValue(new Error('数据库错误'))

      const response = await request(app)
        .post('/api/guide/appointments')
        .set('Authorization', `Bearer ${guideToken}`)
        .send(validAppointmentData)

      expect(response.statusCode).toBe(500)
    })
  })

  describe('PUT /api/guide/appointments/:id/checkin - 到场登记', () => {
    it('成功登记应该返回 200', async () => {
      db.get.mockResolvedValueOnce({ id: 1, machine_id: 1, status: 'booked' })
      db.run
        .mockResolvedValueOnce({ changes: 1 })
        .mockResolvedValueOnce({ changes: 1 })

      const response = await request(app)
        .put('/api/guide/appointments/1/checkin')
        .set('Authorization', `Bearer ${guideToken}`)

      expect(response.statusCode).toBe(200)
      expect(response.body.message).toBe('到场登记成功')
    })

    it('预约不存在时应该返回 404', async () => {
      db.get.mockResolvedValueOnce(null)

      const response = await request(app)
        .put('/api/guide/appointments/999/checkin')
        .set('Authorization', `Bearer ${guideToken}`)

      expect(response.statusCode).toBe(404)
      expect(response.body.error).toBe('预约不存在')
    })

    it('数据库出错时应该返回 500', async () => {
      db.get.mockRejectedValue(new Error('查询错误'))

      const response = await request(app)
        .put('/api/guide/appointments/1/checkin')
        .set('Authorization', `Bearer ${guideToken}`)

      expect(response.statusCode).toBe(500)
    })
  })

  describe('PUT /api/guide/appointments/:id/cancel - 取消预约', () => {
    it('成功取消应该返回 200', async () => {
      const futureDate = new Date()
      futureDate.setDate(futureDate.getDate() + 1)
      const dateStr = futureDate.toISOString().split('T')[0]

      db.get.mockResolvedValueOnce({
        id: 1,
        machine_id: 1,
        status: 'booked',
        date: dateStr,
        start_time: '10:00'
      })
      db.get.mockResolvedValueOnce(null)
      db.run
        .mockResolvedValueOnce({ changes: 1 })
        .mockResolvedValueOnce({ changes: 1 })

      const response = await request(app)
        .put('/api/guide/appointments/1/cancel')
        .set('Authorization', `Bearer ${guideToken}`)
        .send({ cancel_reason: '临时有事' })

      expect(response.statusCode).toBe(200)
      expect(response.body.message).toBe('预约已取消')
    })

    it('预约不存在时应该返回 404', async () => {
      db.get.mockResolvedValueOnce(null)

      const response = await request(app)
        .put('/api/guide/appointments/999/cancel')
        .set('Authorization', `Bearer ${guideToken}`)
        .send({ cancel_reason: '测试' })

      expect(response.statusCode).toBe(404)
      expect(response.body.error).toBe('预约不存在')
    })

    it('状态不是 booked 时不能取消', async () => {
      const futureDate = new Date()
      futureDate.setDate(futureDate.getDate() + 1)
      const dateStr = futureDate.toISOString().split('T')[0]

      db.get.mockResolvedValueOnce({
        id: 1,
        machine_id: 1,
        status: 'checked_in',
        date: dateStr,
        start_time: '10:00'
      })

      const response = await request(app)
        .put('/api/guide/appointments/1/cancel')
        .set('Authorization', `Bearer ${guideToken}`)
        .send({ cancel_reason: '测试' })

      expect(response.statusCode).toBe(400)
      expect(response.body.error).toContain('只能取消状态为')
    })

    it('预约已过开始时间不能取消', async () => {
      const pastDate = new Date()
      pastDate.setHours(pastDate.getHours() - 1)
      const dateStr = pastDate.toISOString().split('T')[0]
      const timeStr = pastDate.toTimeString().slice(0, 5)

      db.get.mockResolvedValueOnce({
        id: 1,
        machine_id: 1,
        status: 'booked',
        date: dateStr,
        start_time: timeStr
      })

      const response = await request(app)
        .put('/api/guide/appointments/1/cancel')
        .set('Authorization', `Bearer ${guideToken}`)
        .send({ cancel_reason: '测试' })

      expect(response.statusCode).toBe(400)
      expect(response.body.error).toContain('不可取消')
    })

    it('取消原因不能为空', async () => {
      const futureDate = new Date()
      futureDate.setDate(futureDate.getDate() + 1)
      const dateStr = futureDate.toISOString().split('T')[0]

      db.get.mockResolvedValueOnce({
        id: 1,
        machine_id: 1,
        status: 'booked',
        date: dateStr,
        start_time: '10:00'
      })

      const response = await request(app)
        .put('/api/guide/appointments/1/cancel')
        .set('Authorization', `Bearer ${guideToken}`)
        .send({ cancel_reason: '' })

      expect(response.statusCode).toBe(400)
      expect(response.body.error).toContain('请填写取消原因')
    })

    it('取消原因为空格时应该被拒绝', async () => {
      const futureDate = new Date()
      futureDate.setDate(futureDate.getDate() + 1)
      const dateStr = futureDate.toISOString().split('T')[0]

      db.get.mockResolvedValueOnce({
        id: 1,
        machine_id: 1,
        status: 'booked',
        date: dateStr,
        start_time: '10:00'
      })

      const response = await request(app)
        .put('/api/guide/appointments/1/cancel')
        .set('Authorization', `Bearer ${guideToken}`)
        .send({ cancel_reason: '   ' })

      expect(response.statusCode).toBe(400)
    })
  })
})
