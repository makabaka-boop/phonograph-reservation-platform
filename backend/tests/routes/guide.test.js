const request = require('supertest');
const { initDatabase, initTestData, createTestApp, generateToken, run, get, all } = require('../setup');

let app;
let adminToken;
let guideToken;
let repairToken;

beforeAll(async () => {
  await initDatabase();
  await initTestData();
  app = createTestApp();

  const admin = await get('SELECT * FROM users WHERE username = ?', ['admin']);
  const guide = await get('SELECT * FROM users WHERE username = ?', ['guide']);
  const repair = await get('SELECT * FROM users WHERE username = ?', ['repair']);

  adminToken = generateToken(admin);
  guideToken = generateToken(guide);
  repairToken = generateToken(repair);
});

describe('Guide Routes', () => {
  describe('Authentication & Authorization', () => {
    it('should return 401 without token', async () => {
      const res = await request(app).get('/api/guide/appointments');
      expect(res.status).toBe(401);
    });

    it('should return 403 for repair role', async () => {
      const res = await request(app)
        .get('/api/guide/appointments')
        .set('Authorization', `Bearer ${repairToken}`);
      expect(res.status).toBe(403);
    });
  });

  describe('GET /api/guide/appointments', () => {
    it('should return appointments with optional filters', async () => {
      const res = await request(app)
        .get('/api/guide/appointments')
        .set('Authorization', `Bearer ${guideToken}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
    });
  });

  describe('POST /api/guide/appointments', () => {
    let machineId;
    let timeSlotId;

    beforeAll(async () => {
      const machine = await get('SELECT * FROM machines WHERE status = ?', ['available']);
      machineId = machine.id;

      const slotResult = await run(
        'INSERT INTO time_slots (machine_id, date, start_time, end_time) VALUES (?, ?, ?, ?)',
        [machineId, '2099-12-31', '09:00', '10:00']
      );
      timeSlotId = slotResult.id;
    });

    it('should create appointment successfully when machine is available', async () => {
      const res = await request(app)
        .post('/api/guide/appointments')
        .set('Authorization', `Bearer ${guideToken}`)
        .send({
          machine_id: machineId,
          time_slot_id: timeSlotId,
          visitor_name: '测试访客',
          visitor_phone: '13800138000',
          visitor_count: 2
        });

      expect(res.status).toBe(200);
      expect(res.body.id).toBeDefined();
      expect(res.body.message).toBe('预约成功');
    });

    it('should reject when machine is disabled', async () => {
      const machine = await get('SELECT * FROM machines WHERE status = ?', ['available']);
      await run('UPDATE machines SET status = ? WHERE id = ?', ['disabled', machine.id]);
      const slotResult = await run(
        'INSERT INTO time_slots (machine_id, date, start_time, end_time) VALUES (?, ?, ?, ?)',
        [machine.id, '2099-12-31', '11:00', '12:00']
      );

      const res = await request(app)
        .post('/api/guide/appointments')
        .set('Authorization', `Bearer ${guideToken}`)
        .send({
          machine_id: machine.id,
          time_slot_id: slotResult.id,
          visitor_name: '测试访客2',
          visitor_phone: '13800138001'
        });

      expect(res.status).toBe(400);
      expect(res.body.error).toContain('不可预约');

      await run('UPDATE machines SET status = ? WHERE id = ?', ['available', machine.id]);
    });

    it('should reject when machine is pending_maintenance', async () => {
      const machine = await get('SELECT * FROM machines WHERE status = ?', ['available']);
      await run('UPDATE machines SET status = ? WHERE id = ?', ['pending_maintenance', machine.id]);
      const slotResult = await run(
        'INSERT INTO time_slots (machine_id, date, start_time, end_time) VALUES (?, ?, ?, ?)',
        [machine.id, '2099-12-31', '13:00', '14:00']
      );

      const res = await request(app)
        .post('/api/guide/appointments')
        .set('Authorization', `Bearer ${guideToken}`)
        .send({
          machine_id: machine.id,
          time_slot_id: slotResult.id,
          visitor_name: '测试访客3',
          visitor_phone: '13800138002'
        });

      expect(res.status).toBe(400);
      expect(res.body.error).toContain('不可预约');

      await run('UPDATE machines SET status = ? WHERE id = ?', ['available', machine.id]);
    });

    it('should reject when time slot already booked', async () => {
      const machine = await get('SELECT * FROM machines WHERE status = ?', ['available']);
      const slotResult = await run(
        'INSERT INTO time_slots (machine_id, date, start_time, end_time) VALUES (?, ?, ?, ?)',
        [machine.id, '2099-12-31', '15:00', '16:00']
      );

      await request(app)
        .post('/api/guide/appointments')
        .set('Authorization', `Bearer ${guideToken}`)
        .send({
          machine_id: machine.id,
          time_slot_id: slotResult.id,
          visitor_name: '先预约访客',
          visitor_phone: '13800138003'
        });

      const res = await request(app)
        .post('/api/guide/appointments')
        .set('Authorization', `Bearer ${guideToken}`)
        .send({
          machine_id: machine.id,
          time_slot_id: slotResult.id,
          visitor_name: '后预约访客',
          visitor_phone: '13800138004'
        });

      expect(res.status).toBe(400);
      expect(res.body.error).toContain('已被预约');
    });
  });

  describe('PUT /api/guide/appointments/:id/checkin', () => {
    it('should check in successfully', async () => {
      const machine = await get('SELECT * FROM machines WHERE status = ?', ['available']);
      if (!machine) {
        await run('UPDATE machines SET status = ? WHERE id = ?', ['available', 1]);
      }
      const m = machine || await get('SELECT * FROM machines WHERE id = ?', [1]);
      const slotResult = await run(
        'INSERT INTO time_slots (machine_id, date, start_time, end_time) VALUES (?, ?, ?, ?)',
        [m.id, '2099-12-31', '16:00', '17:00']
      );

      const apptRes = await request(app)
        .post('/api/guide/appointments')
        .set('Authorization', `Bearer ${guideToken}`)
        .send({
          machine_id: m.id,
          time_slot_id: slotResult.id,
          visitor_name: '签到访客',
          visitor_phone: '13800138005'
        });

      const res = await request(app)
        .put(`/api/guide/appointments/${apptRes.body.id}/checkin`)
        .set('Authorization', `Bearer ${guideToken}`);

      expect(res.status).toBe(200);
      expect(res.body.message).toBe('到场登记成功');
    });

    it('should return 404 for non-existent appointment', async () => {
      const res = await request(app)
        .put('/api/guide/appointments/99999/checkin')
        .set('Authorization', `Bearer ${guideToken}`);

      expect(res.status).toBe(404);
      expect(res.body.error).toBe('预约不存在');
    });
  });

  describe('PUT /api/guide/appointments/:id/complete', () => {
    it('should complete appointment successfully', async () => {
      const machine = await get('SELECT * FROM machines WHERE status IN (?, ?)', ['available', 'booked']);
      const m = machine || await get('SELECT * FROM machines LIMIT 1');
      const slotResult = await run(
        'INSERT INTO time_slots (machine_id, date, start_time, end_time) VALUES (?, ?, ?, ?)',
        [m.id, '2099-12-31', '17:00', '18:00']
      );

      await run('UPDATE machines SET status = ? WHERE id = ?', ['available', m.id]);

      const apptRes = await request(app)
        .post('/api/guide/appointments')
        .set('Authorization', `Bearer ${guideToken}`)
        .send({
          machine_id: m.id,
          time_slot_id: slotResult.id,
          visitor_name: '完成访客',
          visitor_phone: '13800138006'
        });

      await request(app)
        .put(`/api/guide/appointments/${apptRes.body.id}/checkin`)
        .set('Authorization', `Bearer ${guideToken}`);

      const res = await request(app)
        .put(`/api/guide/appointments/${apptRes.body.id}/complete`)
        .set('Authorization', `Bearer ${guideToken}`)
        .send({ audio_clip: 'test_audio.mp3' });

      expect(res.status).toBe(200);
      expect(res.body.message).toBe('体验完成');
    });
  });

  describe('PUT /api/guide/appointments/:id/cancel', () => {
    it('should cancel appointment successfully', async () => {
      const machine = await get('SELECT * FROM machines WHERE status IN (?, ?)', ['available', 'booked']);
      const m = machine || await get('SELECT * FROM machines LIMIT 1');
      const slotResult = await run(
        'INSERT INTO time_slots (machine_id, date, start_time, end_time) VALUES (?, ?, ?, ?)',
        [m.id, '2099-12-31', '18:00', '19:00']
      );

      await run('UPDATE machines SET status = ? WHERE id = ?', ['available', m.id]);

      const apptRes = await request(app)
        .post('/api/guide/appointments')
        .set('Authorization', `Bearer ${guideToken}`)
        .send({
          machine_id: m.id,
          time_slot_id: slotResult.id,
          visitor_name: '取消访客',
          visitor_phone: '13800138007'
        });

      const res = await request(app)
        .put(`/api/guide/appointments/${apptRes.body.id}/cancel`)
        .set('Authorization', `Bearer ${guideToken}`)
        .send({ cancel_reason: '访客临时有事' });

      expect(res.status).toBe(200);
      expect(res.body.message).toBe('预约已取消');
    });

    it('should reject when cancel_reason is empty', async () => {
      const machine = await get('SELECT * FROM machines WHERE status IN (?, ?)', ['available', 'booked']);
      const m = machine || await get('SELECT * FROM machines LIMIT 1');
      const slotResult = await run(
        'INSERT INTO time_slots (machine_id, date, start_time, end_time) VALUES (?, ?, ?, ?)',
        [m.id, '2099-12-31', '19:00', '20:00']
      );

      await run('UPDATE machines SET status = ? WHERE id = ?', ['available', m.id]);

      const apptRes = await request(app)
        .post('/api/guide/appointments')
        .set('Authorization', `Bearer ${guideToken}`)
        .send({
          machine_id: m.id,
          time_slot_id: slotResult.id,
          visitor_name: '无原因取消访客',
          visitor_phone: '13800138008'
        });

      const res = await request(app)
        .put(`/api/guide/appointments/${apptRes.body.id}/cancel`)
        .set('Authorization', `Bearer ${guideToken}`)
        .send({ cancel_reason: '' });

      expect(res.status).toBe(400);
      expect(res.body.error).toBe('请填写取消原因');
    });

    it('should reject when status is not booked', async () => {
      const machine = await get('SELECT * FROM machines LIMIT 1');
      const slotResult = await run(
        'INSERT INTO time_slots (machine_id, date, start_time, end_time) VALUES (?, ?, ?, ?)',
        [machine.id, '2099-12-31', '20:00', '21:00']
      );

      const apptResult = await run(
        'INSERT INTO appointments (machine_id, time_slot_id, visitor_name, status) VALUES (?, ?, ?, ?)',
        [machine.id, slotResult.id, '已完成访客', 'completed']
      );

      const res = await request(app)
        .put(`/api/guide/appointments/${apptResult.id}/cancel`)
        .set('Authorization', `Bearer ${guideToken}`)
        .send({ cancel_reason: '测试原因' });

      expect(res.status).toBe(400);
      expect(res.body.error).toContain('已预约');
    });
  });

  describe('PUT /api/guide/appointments/:id/no-show', () => {
    it('should mark no-show successfully', async () => {
      const machine = await get('SELECT * FROM machines WHERE status IN (?, ?)', ['available', 'booked']);
      const m = machine || await get('SELECT * FROM machines LIMIT 1');
      const slotResult = await run(
        'INSERT INTO time_slots (machine_id, date, start_time, end_time) VALUES (?, ?, ?, ?)',
        [m.id, '2020-01-01', '09:00', '10:00']
      );

      await run('UPDATE machines SET status = ? WHERE id = ?', ['available', m.id]);

      const apptRes = await request(app)
        .post('/api/guide/appointments')
        .set('Authorization', `Bearer ${guideToken}`)
        .send({
          machine_id: m.id,
          time_slot_id: slotResult.id,
          visitor_name: '未到场访客',
          visitor_phone: '13800138009'
        });

      const res = await request(app)
        .put(`/api/guide/appointments/${apptRes.body.id}/no-show`)
        .set('Authorization', `Bearer ${guideToken}`);

      expect(res.status).toBe(200);
      expect(res.body.message).toBe('已标记为未到场');
    });

    it('should reject when status is not booked', async () => {
      const machine = await get('SELECT * FROM machines LIMIT 1');
      const slotResult = await run(
        'INSERT INTO time_slots (machine_id, date, start_time, end_time) VALUES (?, ?, ?, ?)',
        [machine.id, '2020-01-01', '10:00', '11:00']
      );

      const apptResult = await run(
        'INSERT INTO appointments (machine_id, time_slot_id, visitor_name, status) VALUES (?, ?, ?, ?)',
        [machine.id, slotResult.id, '已取消访客', 'cancelled']
      );

      const res = await request(app)
        .put(`/api/guide/appointments/${apptResult.id}/no-show`)
        .set('Authorization', `Bearer ${guideToken}`);

      expect(res.status).toBe(400);
      expect(res.body.error).toContain('已预约');
    });
  });

  describe('POST /api/guide/machines/:id/disable', () => {
    it('should disable machine', async () => {
      const machine = await get('SELECT * FROM machines WHERE status = ?', ['available']);
      const m = machine || await get('SELECT * FROM machines LIMIT 1');
      await run('UPDATE machines SET status = ? WHERE id = ?', ['available', m.id]);

      const res = await request(app)
        .post(`/api/guide/machines/${m.id}/disable`)
        .set('Authorization', `Bearer ${guideToken}`)
        .send({ reason: '设备故障' });

      expect(res.status).toBe(200);
      expect(res.body.message).toBe('机器已临时停用');

      const updated = await get('SELECT status FROM machines WHERE id = ?', [m.id]);
      expect(updated.status).toBe('disabled');
    });
  });

  describe('POST /api/guide/machines/:id/enable', () => {
    it('should enable machine', async () => {
      const machine = await get('SELECT * FROM machines WHERE status = ?', ['disabled']);
      const m = machine || await get('SELECT * FROM machines LIMIT 1');
      await run('UPDATE machines SET status = ? WHERE id = ?', ['disabled', m.id]);

      const res = await request(app)
        .post(`/api/guide/machines/${m.id}/enable`)
        .set('Authorization', `Bearer ${guideToken}`);

      expect(res.status).toBe(200);
      expect(res.body.message).toBe('机器已恢复使用');

      const updated = await get('SELECT status FROM machines WHERE id = ?', [m.id]);
      expect(updated.status).toBe('available');
    });
  });

  describe('POST /api/guide/feedback', () => {
    it('should submit feedback', async () => {
      const machine = await get('SELECT * FROM machines LIMIT 1');

      const res = await request(app)
        .post('/api/guide/feedback')
        .set('Authorization', `Bearer ${guideToken}`)
        .send({
          machine_id: machine.id,
          rating: 5,
          tags: '音质好,体验佳',
          comment: '非常棒的体验',
          visitor_name: '反馈访客'
        });

      expect(res.status).toBe(200);
      expect(res.body.id).toBeDefined();
      expect(res.body.message).toBe('反馈提交成功');
    });
  });

  describe('GET /api/guide/feedback', () => {
    it('should return feedback list with filters', async () => {
      const res = await request(app)
        .get('/api/guide/feedback')
        .set('Authorization', `Bearer ${guideToken}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
    });

    it('should filter feedback by machine_id', async () => {
      const machine = await get('SELECT * FROM machines LIMIT 1');
      const res = await request(app)
        .get(`/api/guide/feedback?machine_id=${machine.id}`)
        .set('Authorization', `Bearer ${guideToken}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
    });
  });
});
