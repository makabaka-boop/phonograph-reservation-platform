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

describe('Admin Routes', () => {
  describe('Authentication & Authorization', () => {
    it('should return 401 without token', async () => {
      const res = await request(app).get('/api/admin/machines');
      expect(res.status).toBe(401);
    });

    it('should return 403 for guide role', async () => {
      const res = await request(app)
        .get('/api/admin/machines')
        .set('Authorization', `Bearer ${guideToken}`);
      expect(res.status).toBe(403);
    });

    it('should return 403 for repair role', async () => {
      const res = await request(app)
        .get('/api/admin/machines')
        .set('Authorization', `Bearer ${repairToken}`);
      expect(res.status).toBe(403);
    });
  });

  describe('GET /api/admin/machines', () => {
    it('should return list of machines', async () => {
      const res = await request(app)
        .get('/api/admin/machines')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
      expect(res.body.length).toBeGreaterThanOrEqual(2);
    });
  });

  describe('POST /api/admin/machines', () => {
    it('should create a new machine', async () => {
      const res = await request(app)
        .post('/api/admin/machines')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: '测试留声机',
          model: 'Test Model',
          serial_number: 'TEST-2024-999',
          maintenance_cycle_days: 20,
          description: '测试用留声机'
        });

      expect(res.status).toBe(200);
      expect(res.body.id).toBeDefined();
      expect(res.body.message).toBe('机器创建成功');
    });
  });

  describe('PUT /api/admin/machines/:id', () => {
    it('should update a machine', async () => {
      const machine = await get('SELECT * FROM machines WHERE serial_number = ?', ['TEST-2024-999']);
      const res = await request(app)
        .put(`/api/admin/machines/${machine.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: '更新后留声机',
          model: 'Updated Model',
          serial_number: 'TEST-2024-999',
          status: 'available',
          maintenance_cycle_days: 25,
          description: '更新后描述'
        });

      expect(res.status).toBe(200);
      expect(res.body.message).toBe('机器更新成功');
    });
  });

  describe('DELETE /api/admin/machines/:id', () => {
    it('should delete a machine', async () => {
      const createRes = await request(app)
        .post('/api/admin/machines')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: '待删除留声机',
          model: 'Delete Model',
          serial_number: 'DEL-2024-001',
          maintenance_cycle_days: 30,
          description: '待删除'
        });

      const machineId = createRes.body.id;

      const res = await request(app)
        .delete(`/api/admin/machines/${machineId}`)
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.message).toBe('机器删除成功');
    });
  });

  describe('GET /api/admin/time-slots', () => {
    it('should return time slots with optional filters', async () => {
      const machine = await get('SELECT * FROM machines LIMIT 1');
      await run(
        'INSERT INTO time_slots (machine_id, date, start_time, end_time) VALUES (?, ?, ?, ?)',
        [machine.id, '2026-07-01', '09:00', '10:00']
      );

      const res = await request(app)
        .get('/api/admin/time-slots')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
    });

    it('should filter time slots by machine_id', async () => {
      const machine = await get('SELECT * FROM machines LIMIT 1');
      const res = await request(app)
        .get(`/api/admin/time-slots?machine_id=${machine.id}`)
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
    });

    it('should filter time slots by date', async () => {
      const res = await request(app)
        .get('/api/admin/time-slots?date=2026-07-01')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
    });
  });

  describe('POST /api/admin/time-slots', () => {
    it('should create a time slot', async () => {
      const machine = await get('SELECT * FROM machines LIMIT 1');
      const res = await request(app)
        .post('/api/admin/time-slots')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          machine_id: machine.id,
          date: '2026-07-15',
          start_time: '10:00',
          end_time: '11:00'
        });

      expect(res.status).toBe(200);
      expect(res.body.id).toBeDefined();
      expect(res.body.message).toBe('时段创建成功');
    });
  });

  describe('POST /api/admin/time-slots/batch', () => {
    it('should batch create time slots', async () => {
      const machine = await get('SELECT * FROM machines LIMIT 1');
      const res = await request(app)
        .post('/api/admin/time-slots/batch')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          machine_id: machine.id,
          start_date: '2026-08-01',
          end_date: '2026-08-03',
          slots: [
            { start_time: '09:00', end_time: '10:00' },
            { start_time: '10:00', end_time: '11:00' }
          ]
        });

      expect(res.status).toBe(200);
      expect(res.body.count).toBe(6);
      expect(res.body.message).toBe('批量创建时段成功');
    });
  });

  describe('DELETE /api/admin/time-slots/:id', () => {
    it('should delete a time slot', async () => {
      const machine = await get('SELECT * FROM machines LIMIT 1');
      const slotResult = await run(
        'INSERT INTO time_slots (machine_id, date, start_time, end_time) VALUES (?, ?, ?, ?)',
        [machine.id, '2026-09-01', '14:00', '15:00']
      );

      const res = await request(app)
        .delete(`/api/admin/time-slots/${slotResult.id}`)
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.message).toBe('时段删除成功');
    });
  });

  describe('GET /api/admin/rules', () => {
    it('should return system rules', async () => {
      const res = await request(app)
        .get('/api/admin/rules')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
    });
  });

  describe('PUT /api/admin/rules/:key', () => {
    it('should update existing rule', async () => {
      await run(
        'INSERT INTO system_rules (rule_key, rule_value, description) VALUES (?, ?, ?)',
        ['max_visitors', '5', '最大访客数']
      );

      const res = await request(app)
        .put('/api/admin/rules/max_visitors')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          rule_value: '10',
          description: '更新后最大访客数'
        });

      expect(res.status).toBe(200);
      expect(res.body.message).toBe('规则更新成功');

      const rule = await get('SELECT * FROM system_rules WHERE rule_key = ?', ['max_visitors']);
      expect(rule.rule_value).toBe('10');
    });

    it('should create new rule when not exists', async () => {
      const res = await request(app)
        .put('/api/admin/rules/new_rule')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          rule_value: 'some_value',
          description: '新规则描述'
        });

      expect(res.status).toBe(200);
      expect(res.body.message).toBe('规则更新成功');

      const rule = await get('SELECT * FROM system_rules WHERE rule_key = ?', ['new_rule']);
      expect(rule).toBeDefined();
      expect(rule.rule_value).toBe('some_value');
    });
  });

  describe('GET /api/admin/users', () => {
    it('should return user list', async () => {
      const res = await request(app)
        .get('/api/admin/users')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
      expect(res.body.length).toBeGreaterThanOrEqual(3);
    });
  });
});
