const request = require('supertest');
const { createTestApp, cleanupTestDb, createUser, createMachine } = require('../helpers/test-setup');

describe('Stats Routes', () => {
  let app;
  let db;
  let userToken;

  beforeEach(async () => {
    const result = createTestApp('../../routes/stats');
    app = result.app;
    db = result.db;
    await db.initDatabase();

    const user = await createUser(db, 'testuser', 'admin', 'Test User');
    userToken = user.token;
  });

  afterEach(() => {
    cleanupTestDb();
  });

  describe('Authentication', () => {
    it('should return 401 without token', async () => {
      const response = await request(app).get('/api/stats/overview');
      expect(response.status).toBe(401);
    });

    it('should allow access with valid token', async () => {
      const response = await request(app)
        .get('/api/stats/overview')
        .set('Authorization', `Bearer ${userToken}`);
      expect(response.status).toBe(200);
    });
  });

  describe('GET /api/stats/overview', () => {
    it('should return overview statistics', async () => {
      await createMachine(db, { name: '机器1', serial_number: 'SN-1', status: 'available' });
      await createMachine(db, { name: '机器2', serial_number: 'SN-2', status: 'available' });
      await createMachine(db, { name: '机器3', serial_number: 'SN-3', status: 'disabled' });

      const response = await request(app)
        .get('/api/stats/overview')
        .set('Authorization', `Bearer ${userToken}`);

      expect(response.status).toBe(200);
      expect(response.body.total_machines).toBeDefined();
      expect(response.body.active_machines).toBeDefined();
      expect(response.body.today_appointments).toBeDefined();
      expect(response.body.today_cancelled).toBeDefined();
      expect(response.body.today_no_show).toBeDefined();
      expect(response.body.pending_maintenance).toBeDefined();
    });

    it('should return zero counts when no data', async () => {
      const response = await request(app)
        .get('/api/stats/overview')
        .set('Authorization', `Bearer ${userToken}`);

      expect(response.status).toBe(200);
      expect(response.body.total_machines).toBe(0);
      expect(response.body.active_machines).toBe(0);
    });

    it('should count machines correctly by status', async () => {
      await createMachine(db, { name: 'A', serial_number: 'SN-A', status: 'available' });
      await createMachine(db, { name: 'B', serial_number: 'SN-B', status: 'available' });
      await createMachine(db, { name: 'C', serial_number: 'SN-C', status: 'booked' });
      await createMachine(db, { name: 'D', serial_number: 'SN-D', status: 'pending_maintenance' });
      await createMachine(db, { name: 'E', serial_number: 'SN-E', status: 'disabled' });

      const response = await request(app)
        .get('/api/stats/overview')
        .set('Authorization', `Bearer ${userToken}`);

      expect(response.status).toBe(200);
      expect(response.body.total_machines).toBe(5);
      expect(response.body.active_machines).toBe(2);
      expect(response.body.pending_maintenance).toBe(2);
    });
  });

  describe('GET /api/stats/appointment-trend', () => {
    it('should return appointment trend data', async () => {
      const response = await request(app)
        .get('/api/stats/appointment-trend?days=30')
        .set('Authorization', `Bearer ${userToken}`);

      expect(response.status).toBe(200);
      expect(Array.isArray(response.body)).toBe(true);
    });
  });

  describe('GET /api/stats/machine-utilization', () => {
    it('should return machine utilization data', async () => {
      await createMachine(db);

      const response = await request(app)
        .get('/api/stats/machine-utilization')
        .set('Authorization', `Bearer ${userToken}`);

      expect(response.status).toBe(200);
      expect(Array.isArray(response.body)).toBe(true);
    });
  });

  describe('GET /api/stats/feedback-tags', () => {
    it('should return empty array when no feedback', async () => {
      const response = await request(app)
        .get('/api/stats/feedback-tags')
        .set('Authorization', `Bearer ${userToken}`);

      expect(response.status).toBe(200);
      expect(Array.isArray(response.body)).toBe(true);
    });

    it('should count feedback tags correctly', async () => {
      const machine = await createMachine(db);
      await db.run(
        'INSERT INTO feedback (machine_id, rating, tags) VALUES (?, ?, ?)',
        [machine.id, 5, '音质好,体验棒']
      );
      await db.run(
        'INSERT INTO feedback (machine_id, rating, tags) VALUES (?, ?, ?)',
        [machine.id, 4, '音质好,服务好']
      );

      const response = await request(app)
        .get('/api/stats/feedback-tags')
        .set('Authorization', `Bearer ${userToken}`);

      expect(response.status).toBe(200);
      const soundQualityTag = response.body.find(t => t.name === '音质好');
      expect(soundQualityTag).toBeDefined();
      expect(soundQualityTag.value).toBe(2);
    });
  });

  describe('GET /api/stats/maintenance-list', () => {
    it('should return maintenance list', async () => {
      await createMachine(db, { status: 'pending_maintenance', name: '待维护' });

      const response = await request(app)
        .get('/api/stats/maintenance-list')
        .set('Authorization', `Bearer ${userToken}`);

      expect(response.status).toBe(200);
      expect(Array.isArray(response.body)).toBe(true);
    });
  });

  describe('GET /api/stats/frequent-disable', () => {
    it('should return frequent disable data', async () => {
      const response = await request(app)
        .get('/api/stats/frequent-disable')
        .set('Authorization', `Bearer ${userToken}`);

      expect(response.status).toBe(200);
      expect(Array.isArray(response.body)).toBe(true);
    });
  });

  describe('GET /api/stats/machines', () => {
    it('should return all machines', async () => {
      await createMachine(db, { name: 'A', serial_number: 'SN-A', status: 'available' });
      await createMachine(db, { name: 'B', serial_number: 'SN-B', status: 'disabled' });

      const response = await request(app)
        .get('/api/stats/machines')
        .set('Authorization', `Bearer ${userToken}`);

      expect(response.status).toBe(200);
      expect(response.body.length).toBe(2);
    });

    it('should filter by status', async () => {
      await createMachine(db, { name: 'A', serial_number: 'SN-A', status: 'available' });
      await createMachine(db, { name: 'B', serial_number: 'SN-B', status: 'disabled' });
      await createMachine(db, { name: 'C', serial_number: 'SN-C', status: 'booked' });

      const response = await request(app)
        .get('/api/stats/machines?status=available')
        .set('Authorization', `Bearer ${userToken}`);

      expect(response.status).toBe(200);
      expect(response.body.length).toBe(1);
      expect(response.body[0].status).toBe('available');
    });
  });

  describe('GET /api/stats/time-slots/available', () => {
    it('should return available time slots', async () => {
      const machine = await createMachine(db);
      const today = new Date().toISOString().split('T')[0];
      await db.run(
        'INSERT INTO time_slots (machine_id, date, start_time, end_time) VALUES (?, ?, ?, ?)',
        [machine.id, today, '09:00', '10:00']
      );

      const response = await request(app)
        .get(`/api/stats/time-slots/available?machine_id=${machine.id}&date=${today}`)
        .set('Authorization', `Bearer ${userToken}`);

      expect(response.status).toBe(200);
      expect(Array.isArray(response.body)).toBe(true);
    });
  });

  describe('GET /api/stats/overdue-maintenance', () => {
    it('should return overdue maintenance data', async () => {
      const response = await request(app)
        .get('/api/stats/overdue-maintenance')
        .set('Authorization', `Bearer ${userToken}`);

      expect(response.status).toBe(200);
      expect(Array.isArray(response.body)).toBe(true);
    });
  });
});
