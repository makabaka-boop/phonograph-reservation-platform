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

describe('Repair Routes', () => {
  describe('Authentication & Authorization', () => {
    it('should return 401 without token', async () => {
      const res = await request(app).get('/api/repair/maintenance');
      expect(res.status).toBe(401);
    });

    it('should return 403 for guide role', async () => {
      const res = await request(app)
        .get('/api/repair/maintenance')
        .set('Authorization', `Bearer ${guideToken}`);
      expect(res.status).toBe(403);
    });
  });

  describe('GET /api/repair/maintenance', () => {
    it('should return maintenance records with filters', async () => {
      const res = await request(app)
        .get('/api/repair/maintenance')
        .set('Authorization', `Bearer ${repairToken}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
    });

    it('should filter by machine_id', async () => {
      const machine = await get('SELECT * FROM machines LIMIT 1');
      const res = await request(app)
        .get(`/api/repair/maintenance?machine_id=${machine.id}`)
        .set('Authorization', `Bearer ${repairToken}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
    });

    it('should filter by type', async () => {
      const res = await request(app)
        .get('/api/repair/maintenance?type=oil')
        .set('Authorization', `Bearer ${repairToken}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
    });
  });

  describe('POST /api/repair/maintenance', () => {
    it('should create maintenance record with shutdown type and set machine to pending_maintenance', async () => {
      const machine = await get('SELECT * FROM machines WHERE status = ?', ['available']);
      const m = machine || await get('SELECT * FROM machines LIMIT 1');
      await run('UPDATE machines SET status = ? WHERE id = ?', ['available', m.id]);

      const res = await request(app)
        .post('/api/repair/maintenance')
        .set('Authorization', `Bearer ${repairToken}`)
        .send({
          machine_id: m.id,
          type: 'shutdown',
          result: 'success',
          notes: '关机维护'
        });

      expect(res.status).toBe(200);
      expect(res.body.id).toBeDefined();
      expect(res.body.message).toBe('维护记录创建成功');

      const updated = await get('SELECT status FROM machines WHERE id = ?', [m.id]);
      expect(updated.status).toBe('pending_maintenance');
    });

    it('should create maintenance record with oil type and set machine to recovering', async () => {
      const machine = await get('SELECT * FROM machines WHERE status = ?', ['pending_maintenance']);
      const m = machine || await get('SELECT * FROM machines LIMIT 1');
      await run('UPDATE machines SET status = ? WHERE id = ?', ['pending_maintenance', m.id]);

      const res = await request(app)
        .post('/api/repair/maintenance')
        .set('Authorization', `Bearer ${repairToken}`)
        .send({
          machine_id: m.id,
          type: 'oil',
          result: 'success',
          notes: '上油维护'
        });

      expect(res.status).toBe(200);
      expect(res.body.id).toBeDefined();
      expect(res.body.message).toBe('维护记录创建成功');

      const updated = await get('SELECT status FROM machines WHERE id = ?', [m.id]);
      expect(updated.status).toBe('recovering');
    });

    it('should create maintenance record with recheck type and set machine to available', async () => {
      const machine = await get('SELECT * FROM machines WHERE status = ?', ['recovering']);
      const m = machine || await get('SELECT * FROM machines LIMIT 1');
      await run('UPDATE machines SET status = ? WHERE id = ?', ['recovering', m.id]);

      const res = await request(app)
        .post('/api/repair/maintenance')
        .set('Authorization', `Bearer ${repairToken}`)
        .send({
          machine_id: m.id,
          type: 'recheck',
          result: 'success',
          notes: '复检通过'
        });

      expect(res.status).toBe(200);
      expect(res.body.id).toBeDefined();
      expect(res.body.message).toBe('维护记录创建成功');

      const updated = await get('SELECT status FROM machines WHERE id = ?', [m.id]);
      expect(updated.status).toBe('available');
    });
  });

  describe('GET /api/repair/machines/need-maintenance', () => {
    it('should return machines needing maintenance', async () => {
      const res = await request(app)
        .get('/api/repair/machines/need-maintenance')
        .set('Authorization', `Bearer ${repairToken}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
    });
  });

  describe('GET /api/repair/test-runs/failed', () => {
    it('should return failed test run records', async () => {
      const res = await request(app)
        .get('/api/repair/test-runs/failed')
        .set('Authorization', `Bearer ${repairToken}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
    });

    it('should return failed test runs with custom days parameter', async () => {
      const res = await request(app)
        .get('/api/repair/test-runs/failed?days=30')
        .set('Authorization', `Bearer ${repairToken}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
    });
  });
});
