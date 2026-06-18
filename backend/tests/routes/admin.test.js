const request = require('supertest');
const { createTestApp, cleanupTestDb, createUser, createMachine } = require('../helpers/test-setup');

describe('Admin Routes', () => {
  let app;
  let db;
  let adminToken;
  let guideToken;

  beforeEach(async () => {
    const result = createTestApp('../../routes/admin');
    app = result.app;
    db = result.db;
    await db.initDatabase();

    const admin = await createUser(db, 'adminuser', 'admin', 'Admin User');
    adminToken = admin.token;

    const guide = await createUser(db, 'guideuser', 'guide', 'Guide User');
    guideToken = guide.token;
  });

  afterEach(() => {
    cleanupTestDb();
  });

  describe('Authentication & Authorization', () => {
    it('should return 401 without token', async () => {
      const response = await request(app).get('/api/admin/machines');
      expect(response.status).toBe(401);
    });

    it('should return 403 with guide role', async () => {
      const response = await request(app)
        .get('/api/admin/machines')
        .set('Authorization', `Bearer ${guideToken}`);
      expect(response.status).toBe(403);
    });

    it('should allow access with admin role', async () => {
      const response = await request(app)
        .get('/api/admin/machines')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(response.status).toBe(200);
    });
  });

  describe('GET /api/admin/machines', () => {
    it('should return empty list when no machines', async () => {
      const response = await request(app)
        .get('/api/admin/machines')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(response.status).toBe(200);
      expect(Array.isArray(response.body)).toBe(true);
      expect(response.body.length).toBe(0);
    });

    it('should return list of machines', async () => {
      await createMachine(db, { name: '机器A', serial_number: 'SN-001' });
      await createMachine(db, { name: '机器B', serial_number: 'SN-002', status: 'booked' });

      const response = await request(app)
        .get('/api/admin/machines')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(response.status).toBe(200);
      expect(response.body.length).toBe(2);
    });
  });

  describe('POST /api/admin/machines', () => {
    it('should create a new machine', async () => {
      const machineData = {
        name: '新机器',
        model: 'New Model',
        serial_number: 'SN-NEW-001',
        maintenance_cycle_days: 25,
        description: '测试新机器'
      };

      const response = await request(app)
        .post('/api/admin/machines')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(machineData);

      expect(response.status).toBe(200);
      expect(response.body.id).toBeDefined();
      expect(response.body.message).toBe('机器创建成功');

      const createdMachine = await db.get('SELECT * FROM machines WHERE id = ?', [response.body.id]);
      expect(createdMachine.name).toBe(machineData.name);
    });

    it('should default maintenance_cycle_days to 30', async () => {
      const response = await request(app)
        .post('/api/admin/machines')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: '默认周期', serial_number: 'SN-DEFAULT' });

      expect(response.status).toBe(200);
      const created = await db.get('SELECT * FROM machines WHERE id = ?', [response.body.id]);
      expect(created.maintenance_cycle_days).toBe(30);
    });

    it('should default status to available', async () => {
      const response = await request(app)
        .post('/api/admin/machines')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: '默认状态', serial_number: 'SN-STATUS' });

      expect(response.status).toBe(200);
      const created = await db.get('SELECT * FROM machines WHERE id = ?', [response.body.id]);
      expect(created.status).toBe('available');
    });
  });

  describe('PUT /api/admin/machines/:id', () => {
    let machineId;

    beforeEach(async () => {
      const machine = await createMachine(db, { name: '原始名称', serial_number: 'SN-UPDATE' });
      machineId = machine.id;
    });

    it('should update machine details', async () => {
      const updateData = {
        name: '更新后名称',
        model: 'Updated Model',
        serial_number: 'SN-UPDATED',
        status: 'disabled',
        maintenance_cycle_days: 40,
        description: '更新后的描述'
      };

      const response = await request(app)
        .put(`/api/admin/machines/${machineId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send(updateData);

      expect(response.status).toBe(200);
      expect(response.body.message).toBe('机器更新成功');

      const updated = await db.get('SELECT * FROM machines WHERE id = ?', [machineId]);
      expect(updated.name).toBe(updateData.name);
      expect(updated.status).toBe('disabled');
    });
  });

  describe('DELETE /api/admin/machines/:id', () => {
    let machineId;

    beforeEach(async () => {
      const machine = await createMachine(db, { name: '待删除', serial_number: 'SN-DELETE' });
      machineId = machine.id;
    });

    it('should delete a machine', async () => {
      const response = await request(app)
        .delete(`/api/admin/machines/${machineId}`)
        .set('Authorization', `Bearer ${adminToken}`);

      expect(response.status).toBe(200);
      expect(response.body.message).toBe('机器删除成功');

      const deleted = await db.get('SELECT * FROM machines WHERE id = ?', [machineId]);
      expect(deleted).toBeUndefined();
    });
  });

  describe('GET /api/admin/time-slots', () => {
    it('should return time slots', async () => {
      const machine = await createMachine(db, { name: '时段测试', serial_number: 'SN-TIMESLOT' });
      await db.run(
        'INSERT INTO time_slots (machine_id, date, start_time, end_time) VALUES (?, ?, ?, ?)',
        [machine.id, '2025-01-15', '09:00', '10:00']
      );

      const response = await request(app)
        .get('/api/admin/time-slots')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(response.status).toBe(200);
      expect(Array.isArray(response.body)).toBe(true);
    });
  });

  describe('POST /api/admin/time-slots', () => {
    it('should create a time slot', async () => {
      const machine = await createMachine(db);

      const slotData = {
        machine_id: machine.id,
        date: '2025-01-20',
        start_time: '14:00',
        end_time: '15:00'
      };

      const response = await request(app)
        .post('/api/admin/time-slots')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(slotData);

      expect(response.status).toBe(200);
      expect(response.body.id).toBeDefined();
      expect(response.body.message).toBe('时段创建成功');
    });
  });

  describe('POST /api/admin/time-slots/batch', () => {
    it('should batch create time slots', async () => {
      const machine = await createMachine(db);

      const batchData = {
        machine_id: machine.id,
        start_date: '2025-02-01',
        end_date: '2025-02-03',
        slots: [
          { start_time: '09:00', end_time: '10:00' },
          { start_time: '10:00', end_time: '11:00' }
        ]
      };

      const response = await request(app)
        .post('/api/admin/time-slots/batch')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(batchData);

      expect(response.status).toBe(200);
      expect(response.body.count).toBe(6);
    });
  });

  describe('GET /api/admin/rules', () => {
    it('should return system rules', async () => {
      await db.run(
        'INSERT INTO system_rules (rule_key, rule_value, description) VALUES (?, ?, ?)',
        ['max_visitors', '10', '最大访客数']
      );

      const response = await request(app)
        .get('/api/admin/rules')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(response.status).toBe(200);
      expect(response.body.length).toBe(1);
      expect(response.body[0].rule_key).toBe('max_visitors');
    });
  });

  describe('PUT /api/admin/rules/:key', () => {
    it('should create new rule if not exists', async () => {
      const response = await request(app)
        .put('/api/admin/rules/new_rule')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ rule_value: 'new_value', description: '新规则' });

      expect(response.status).toBe(200);
      const rule = await db.get('SELECT * FROM system_rules WHERE rule_key = ?', ['new_rule']);
      expect(rule.rule_value).toBe('new_value');
    });

    it('should update existing rule', async () => {
      await db.run(
        'INSERT INTO system_rules (rule_key, rule_value, description) VALUES (?, ?, ?)',
        ['existing_rule', 'old_value', '旧规则']
      );

      const response = await request(app)
        .put('/api/admin/rules/existing_rule')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ rule_value: 'updated_value', description: '更新后的规则' });

      expect(response.status).toBe(200);
      const rule = await db.get('SELECT * FROM system_rules WHERE rule_key = ?', ['existing_rule']);
      expect(rule.rule_value).toBe('updated_value');
    });
  });

  describe('GET /api/admin/users', () => {
    it('should return users list', async () => {
      const response = await request(app)
        .get('/api/admin/users')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(response.status).toBe(200);
      expect(Array.isArray(response.body)).toBe(true);
      expect(response.body.length).toBeGreaterThanOrEqual(2);
      expect(response.body[0].password).toBeUndefined();
    });
  });
});
