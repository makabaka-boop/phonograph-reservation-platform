const request = require('supertest');
const { createTestApp, cleanupTestDb, createUser, createMachine } = require('../helpers/test-setup');

describe('Repair Routes', () => {
  let app;
  let db;
  let repairUser;
  let repairToken;
  let adminToken;
  let guideToken;

  beforeEach(async () => {
    const result = createTestApp('../../routes/repair');
    app = result.app;
    db = result.db;
    await db.initDatabase();

    const repair = await createUser(db, 'repairuser', 'repair', 'Repair User');
    repairUser = repair.user;
    repairToken = repair.token;

    const admin = await createUser(db, 'adminuser', 'admin', 'Admin User');
    adminToken = admin.token;

    const guide = await createUser(db, 'guideuser', 'guide', 'Guide User');
    guideToken = guide.token;
  });

  afterEach(() => {
    cleanupTestDb();
  });

  describe('Authorization', () => {
    it('should return 401 without token', async () => {
      const response = await request(app).get('/api/repair/maintenance');
      expect(response.status).toBe(401);
    });

    it('should return 403 for guide role', async () => {
      const response = await request(app)
        .get('/api/repair/maintenance')
        .set('Authorization', `Bearer ${guideToken}`);
      expect(response.status).toBe(403);
    });

    it('should allow repair role', async () => {
      const response = await request(app)
        .get('/api/repair/maintenance')
        .set('Authorization', `Bearer ${repairToken}`);
      expect(response.status).toBe(200);
    });

    it('should allow admin role', async () => {
      const response = await request(app)
        .get('/api/repair/maintenance')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(response.status).toBe(200);
    });
  });

  describe('GET /api/repair/maintenance', () => {
    it('should return empty list when no records', async () => {
      const response = await request(app)
        .get('/api/repair/maintenance')
        .set('Authorization', `Bearer ${repairToken}`);

      expect(response.status).toBe(200);
      expect(response.body.length).toBe(0);
    });

    it('should return maintenance records', async () => {
      const machine = await createMachine(db);
      await db.run(
        'INSERT INTO maintenance_records (machine_id, repairer_id, type, result, notes) VALUES (?, ?, ?, ?, ?)',
        [machine.id, repairUser.id, 'oil', 'success', '正常保养']
      );

      const response = await request(app)
        .get('/api/repair/maintenance')
        .set('Authorization', `Bearer ${repairToken}`);

      expect(response.status).toBe(200);
      expect(response.body.length).toBe(1);
      expect(response.body[0].machine_name).toBeDefined();
    });
  });

  describe('POST /api/repair/maintenance', () => {
    it('should create a maintenance record', async () => {
      const machine = await createMachine(db);

      const response = await request(app)
        .post('/api/repair/maintenance')
        .set('Authorization', `Bearer ${repairToken}`)
        .send({
          machine_id: machine.id,
          type: 'test_run',
          result: 'success',
          notes: '试转正常'
        });

      expect(response.status).toBe(200);
      expect(response.body.id).toBeDefined();
      expect(response.body.message).toBe('维护记录创建成功');
    });

    it('should set machine to pending_maintenance after shutdown success', async () => {
      const machine = await createMachine(db, { status: 'available' });

      await request(app)
        .post('/api/repair/maintenance')
        .set('Authorization', `Bearer ${repairToken}`)
        .send({ machine_id: machine.id, type: 'shutdown', result: 'success' });

      const updated = await db.get('SELECT status FROM machines WHERE id = ?', [machine.id]);
      expect(updated.status).toBe('pending_maintenance');
    });

    it('should set machine to recovering after oil success', async () => {
      const machine = await createMachine(db, { status: 'available' });

      await request(app)
        .post('/api/repair/maintenance')
        .set('Authorization', `Bearer ${repairToken}`)
        .send({ machine_id: machine.id, type: 'oil', result: 'success' });

      const updated = await db.get('SELECT status, last_maintenance_date FROM machines WHERE id = ?', [machine.id]);
      expect(updated.status).toBe('recovering');
      expect(updated.last_maintenance_date).toBeDefined();
    });

    it('should set machine to available after recheck success', async () => {
      const machine = await createMachine(db, { status: 'recovering' });

      await request(app)
        .post('/api/repair/maintenance')
        .set('Authorization', `Bearer ${repairToken}`)
        .send({ machine_id: machine.id, type: 'recheck', result: 'success' });

      const updated = await db.get('SELECT status FROM machines WHERE id = ?', [machine.id]);
      expect(updated.status).toBe('available');
    });
  });

  describe('GET /api/repair/machines/need-maintenance', () => {
    it('should return machines needing maintenance', async () => {
      await createMachine(db, { status: 'pending_maintenance', name: '待维护1' });
      await createMachine(db, { status: 'disabled', name: '已停用' });
      await createMachine(db, { status: 'available', name: '正常机器' });

      const response = await request(app)
        .get('/api/repair/machines/need-maintenance')
        .set('Authorization', `Bearer ${repairToken}`);

      expect(response.status).toBe(200);
      expect(Array.isArray(response.body)).toBe(true);
      expect(response.body.length).toBeGreaterThanOrEqual(2);
    });
  });
});
