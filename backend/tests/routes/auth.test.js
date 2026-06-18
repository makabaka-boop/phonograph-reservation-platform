const request = require('supertest');
const { initDatabase, initTestData, createTestApp, run } = require('../setup');

let app;

beforeAll(async () => {
  await initDatabase();
  await initTestData();
  app = createTestApp();
});

describe('Auth Routes', () => {
  describe('POST /api/auth/login', () => {
    it('should login successfully with correct admin credentials', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ username: 'admin', password: 'admin123' });

      expect(res.status).toBe(200);
      expect(res.body.token).toBeDefined();
      expect(res.body.user).toBeDefined();
      expect(res.body.user.username).toBe('admin');
      expect(res.body.user.role).toBe('admin');
      expect(res.body.user.name).toBe('系统管理员');
    });

    it('should login successfully with correct guide credentials', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ username: 'guide', password: 'guide123' });

      expect(res.status).toBe(200);
      expect(res.body.token).toBeDefined();
      expect(res.body.user).toBeDefined();
      expect(res.body.user.username).toBe('guide');
      expect(res.body.user.role).toBe('guide');
    });

    it('should return 401 for non-existent username', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ username: 'nonexistent', password: 'password' });

      expect(res.status).toBe(401);
      expect(res.body.error).toBe('用户名或密码错误');
    });

    it('should return 401 for wrong password', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ username: 'admin', password: 'wrongpassword' });

      expect(res.status).toBe(401);
      expect(res.body.error).toBe('用户名或密码错误');
    });

    it('should return 500 on server error', async () => {
      jest.resetModules();
      jest.mock('../../database', () => ({
        db: {},
        initDatabase: jest.fn(),
        migrateDatabase: jest.fn(),
        run: jest.fn(),
        get: jest.fn().mockRejectedValue(new Error('Database connection failed')),
        all: jest.fn()
      }));

      const express = require('express');
      const errorApp = express();
      errorApp.use(express.json());
      const { router: authRouter } = require('../../routes/auth');
      errorApp.use('/api/auth', authRouter);

      const res = await request(errorApp)
        .post('/api/auth/login')
        .send({ username: 'admin', password: 'admin123' });

      expect(res.status).toBe(500);
      expect(res.body.error).toBe('Database connection failed');
    });
  });
});
