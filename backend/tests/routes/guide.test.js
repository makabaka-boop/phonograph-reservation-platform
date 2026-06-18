const request = require('supertest');
const { createTestApp, cleanupTestDb, createUser, createMachine, createTimeSlot, getFutureDate, getPastDate } = require('../helpers/test-setup');

describe('Guide Routes', () => {
  let app;
  let db;
  let guideUser;
  let guideToken;
  let adminToken;
  let repairToken;

  beforeEach(async () => {
    const result = createTestApp('../../routes/guide');
    app = result.app;
    db = result.db;
    await db.initDatabase();

    const guide = await createUser(db, 'guideuser', 'guide', 'Guide User');
    guideUser = guide.user;
    guideToken = guide.token;

    const admin = await createUser(db, 'adminuser', 'admin', 'Admin User');
    adminToken = admin.token;

    const repair = await createUser(db, 'repairuser', 'repair', 'Repair User');
    repairToken = repair.token;
  });

  afterEach(() => {
    cleanupTestDb();
  });

  describe('Authorization', () => {
    it('should return 401 without token', async () => {
      const response = await request(app).get('/api/guide/appointments');
      expect(response.status).toBe(401);
    });

    it('should return 403 for repair role', async () => {
      const response = await request(app)
        .get('/api/guide/appointments')
        .set('Authorization', `Bearer ${repairToken}`);
      expect(response.status).toBe(403);
    });

    it('should allow guide role', async () => {
      const response = await request(app)
        .get('/api/guide/appointments')
        .set('Authorization', `Bearer ${guideToken}`);
      expect(response.status).toBe(200);
    });

    it('should allow admin role', async () => {
      const response = await request(app)
        .get('/api/guide/appointments')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(response.status).toBe(200);
    });
  });

  describe('GET /api/guide/appointments', () => {
    it('should return empty list when no appointments', async () => {
      const response = await request(app)
        .get('/api/guide/appointments')
        .set('Authorization', `Bearer ${guideToken}`);

      expect(response.status).toBe(200);
      expect(response.body.length).toBe(0);
    });

    it('should return appointments with machine info', async () => {
      const machine = await createMachine(db);
      const slot = await createTimeSlot(db, machine.id);
      await db.run(
        'INSERT INTO appointments (machine_id, time_slot_id, visitor_name, status) VALUES (?, ?, ?, ?)',
        [machine.id, slot.id, '访客张三', 'booked']
      );

      const response = await request(app)
        .get('/api/guide/appointments')
        .set('Authorization', `Bearer ${guideToken}`);

      expect(response.status).toBe(200);
      expect(response.body.length).toBe(1);
      expect(response.body[0].machine_name).toBeDefined();
    });
  });

  describe('POST /api/guide/appointments', () => {
    it('should create a new appointment', async () => {
      const machine = await createMachine(db, { status: 'available' });
      const slot = await createTimeSlot(db, machine.id);

      const response = await request(app)
        .post('/api/guide/appointments')
        .set('Authorization', `Bearer ${guideToken}`)
        .send({
          machine_id: machine.id,
          time_slot_id: slot.id,
          visitor_name: '测试访客',
          visitor_phone: '13800138000',
          visitor_count: 2
        });

      expect(response.status).toBe(200);
      expect(response.body.id).toBeDefined();
      expect(response.body.message).toBe('预约成功');
    });

    it('should return 400 if machine does not exist', async () => {
      const response = await request(app)
        .post('/api/guide/appointments')
        .set('Authorization', `Bearer ${guideToken}`)
        .send({ machine_id: 99999, time_slot_id: 1, visitor_name: '测试' });

      expect(response.status).toBe(400);
      expect(response.body.error).toContain('机器不存在');
    });

    it('should return 400 if machine is disabled', async () => {
      const machine = await createMachine(db, { status: 'disabled' });
      const slot = await createTimeSlot(db, machine.id);

      const response = await request(app)
        .post('/api/guide/appointments')
        .set('Authorization', `Bearer ${guideToken}`)
        .send({ machine_id: machine.id, time_slot_id: slot.id, visitor_name: '测试' });

      expect(response.status).toBe(400);
      expect(response.body.error).toContain('不可预约');
    });

    it('should default visitor_count to 1', async () => {
      const machine = await createMachine(db, { status: 'available' });
      const slot = await createTimeSlot(db, machine.id);

      const response = await request(app)
        .post('/api/guide/appointments')
        .set('Authorization', `Bearer ${guideToken}`)
        .send({ machine_id: machine.id, time_slot_id: slot.id, visitor_name: '测试' });

      expect(response.status).toBe(200);
      const appt = await db.get('SELECT * FROM appointments WHERE id = ?', [response.body.id]);
      expect(appt.visitor_count).toBe(1);
    });
  });

  describe('PUT /api/guide/appointments/:id/checkin', () => {
    it('should check in an appointment', async () => {
      const machine = await createMachine(db, { status: 'booked' });
      const slot = await createTimeSlot(db, machine.id);
      const apptResult = await db.run(
        'INSERT INTO appointments (machine_id, time_slot_id, visitor_name, status) VALUES (?, ?, ?, ?)',
        [machine.id, slot.id, '测试访客', 'booked']
      );

      const response = await request(app)
        .put(`/api/guide/appointments/${apptResult.id}/checkin`)
        .set('Authorization', `Bearer ${guideToken}`);

      expect(response.status).toBe(200);
      expect(response.body.message).toBe('到场登记成功');
    });

    it('should return 404 if appointment not found', async () => {
      const response = await request(app)
        .put('/api/guide/appointments/99999/checkin')
        .set('Authorization', `Bearer ${guideToken}`);

      expect(response.status).toBe(404);
    });
  });

  describe('PUT /api/guide/appointments/:id/cancel', () => {
    it('should cancel a booked appointment with reason', async () => {
      const machine = await createMachine(db, { status: 'booked' });
      const futureDate = getFutureDate(2);
      const slot = await createTimeSlot(db, machine.id, futureDate, '23:00', '23:59');
      const apptResult = await db.run(
        'INSERT INTO appointments (machine_id, time_slot_id, visitor_name, status) VALUES (?, ?, ?, ?)',
        [machine.id, slot.id, '测试访客', 'booked']
      );

      const response = await request(app)
        .put(`/api/guide/appointments/${apptResult.id}/cancel`)
        .set('Authorization', `Bearer ${guideToken}`)
        .send({ cancel_reason: '访客临时有事' });

      expect(response.status).toBe(200);
      expect(response.body.message).toBe('预约已取消');
    });

    it('should return 400 if cancel_reason is empty', async () => {
      const machine = await createMachine(db, { status: 'booked' });
      const futureDate = getFutureDate(2);
      const slot = await createTimeSlot(db, machine.id, futureDate, '23:00', '23:59');
      const apptResult = await db.run(
        'INSERT INTO appointments (machine_id, time_slot_id, visitor_name, status) VALUES (?, ?, ?, ?)',
        [machine.id, slot.id, '测试访客', 'booked']
      );

      const response = await request(app)
        .put(`/api/guide/appointments/${apptResult.id}/cancel`)
        .set('Authorization', `Bearer ${guideToken}`)
        .send({ cancel_reason: '   ' });

      expect(response.status).toBe(400);
      expect(response.body.error).toContain('请填写取消原因');
    });

    it('should return 404 if appointment not found', async () => {
      const response = await request(app)
        .put('/api/guide/appointments/99999/cancel')
        .set('Authorization', `Bearer ${guideToken}`)
        .send({ cancel_reason: '测试' });

      expect(response.status).toBe(404);
    });
  });

  describe('POST /api/guide/machines/:id/disable', () => {
    it('should disable a machine', async () => {
      const machine = await createMachine(db, { status: 'available' });

      const response = await request(app)
        .post(`/api/guide/machines/${machine.id}/disable`)
        .set('Authorization', `Bearer ${guideToken}`)
        .send({ reason: '机器需要维修' });

      expect(response.status).toBe(200);
      expect(response.body.message).toBe('机器已临时停用');
    });
  });

  describe('POST /api/guide/machines/:id/enable', () => {
    it('should enable a disabled machine', async () => {
      const machine = await createMachine(db, { status: 'disabled' });
      await db.run(
        'INSERT INTO machine_disable_logs (machine_id, guide_id, reason) VALUES (?, ?, ?)',
        [machine.id, guideUser.id, '测试停用']
      );

      const response = await request(app)
        .post(`/api/guide/machines/${machine.id}/enable`)
        .set('Authorization', `Bearer ${guideToken}`);

      expect(response.status).toBe(200);
      expect(response.body.message).toBe('机器已恢复使用');
    });
  });

  describe('POST /api/guide/feedback', () => {
    it('should create feedback', async () => {
      const machine = await createMachine(db);

      const response = await request(app)
        .post('/api/guide/feedback')
        .set('Authorization', `Bearer ${guideToken}`)
        .send({
          machine_id: machine.id,
          rating: 5,
          tags: '音质好,体验棒',
          comment: '非常棒的体验',
          visitor_name: '访客张三'
        });

      expect(response.status).toBe(200);
      expect(response.body.id).toBeDefined();
      expect(response.body.message).toBe('反馈提交成功');
    });
  });

  describe('GET /api/guide/feedback', () => {
    it('should return feedback list', async () => {
      const machine = await createMachine(db);
      await db.run(
        'INSERT INTO feedback (machine_id, guide_id, rating, comment, visitor_name) VALUES (?, ?, ?, ?, ?)',
        [machine.id, guideUser.id, 5, '很好', '访客']
      );

      const response = await request(app)
        .get('/api/guide/feedback')
        .set('Authorization', `Bearer ${guideToken}`);

      expect(response.status).toBe(200);
      expect(Array.isArray(response.body)).toBe(true);
    });
  });
});
