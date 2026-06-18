const request = require('supertest');
const { initDatabase, initTestData, createTestApp, generateToken, run, get, all } = require('../setup');

let app;
let adminToken;

beforeAll(async () => {
  await initDatabase();
  await initTestData();
  app = createTestApp();

  const admin = await get('SELECT * FROM users WHERE username = ?', ['admin']);
  adminToken = generateToken(admin);
});

describe('Stats Routes', () => {
  describe('Authentication', () => {
    it('should return 401 without token', async () => {
      const res = await request(app).get('/api/stats/overview');
      expect(res.status).toBe(401);
    });
  });

  describe('GET /api/stats/overview', () => {
    it('should return overview statistics', async () => {
      const res = await request(app)
        .get('/api/stats/overview')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('total_machines');
      expect(res.body).toHaveProperty('active_machines');
      expect(res.body).toHaveProperty('today_appointments');
      expect(res.body).toHaveProperty('today_cancelled');
      expect(res.body).toHaveProperty('today_no_show');
      expect(res.body).toHaveProperty('pending_maintenance');
      expect(typeof res.body.total_machines).toBe('number');
    });
  });

  describe('GET /api/stats/appointment-trend', () => {
    it('should return appointment trend data', async () => {
      const res = await request(app)
        .get('/api/stats/appointment-trend')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
    });

    it('should accept days parameter', async () => {
      const res = await request(app)
        .get('/api/stats/appointment-trend?days=7')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
    });
  });

  describe('GET /api/stats/machine-utilization', () => {
    it('should return machine utilization data', async () => {
      const res = await request(app)
        .get('/api/stats/machine-utilization')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
    });
  });

  describe('GET /api/stats/feedback-tags', () => {
    it('should return feedback tag statistics', async () => {
      const res = await request(app)
        .get('/api/stats/feedback-tags')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
    });
  });

  describe('GET /api/stats/maintenance-list', () => {
    it('should return maintenance list', async () => {
      const res = await request(app)
        .get('/api/stats/maintenance-list')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
    });
  });

  describe('GET /api/stats/frequent-disable', () => {
    it('should return frequent disable data', async () => {
      const res = await request(app)
        .get('/api/stats/frequent-disable')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
    });

    it('should accept days and threshold parameters', async () => {
      const res = await request(app)
        .get('/api/stats/frequent-disable?days=60&threshold=2')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
    });
  });

  describe('GET /api/stats/test-runs-failed', () => {
    it('should return failed test run stats', async () => {
      const res = await request(app)
        .get('/api/stats/test-runs-failed')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
    });

    it('should accept days parameter', async () => {
      const res = await request(app)
        .get('/api/stats/test-runs-failed?days=14')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
    });
  });

  describe('GET /api/stats/overdue-maintenance', () => {
    it('should return overdue maintenance data', async () => {
      const res = await request(app)
        .get('/api/stats/overdue-maintenance')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
    });
  });

  describe('GET /api/stats/machines', () => {
    it('should return machines list', async () => {
      const res = await request(app)
        .get('/api/stats/machines')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
      expect(res.body.length).toBeGreaterThanOrEqual(2);
    });

    it('should filter machines by status', async () => {
      const res = await request(app)
        .get('/api/stats/machines?status=available')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
      res.body.forEach(m => {
        expect(m.status).toBe('available');
      });
    });
  });

  describe('GET /api/stats/time-slots/available', () => {
    it('should return available time slots', async () => {
      const machine = await get('SELECT * FROM machines LIMIT 1');
      const res = await request(app)
        .get(`/api/stats/time-slots/available?machine_id=${machine.id}&date=2099-12-31`)
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
    });
  });
});
