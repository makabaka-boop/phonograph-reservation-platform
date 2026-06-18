const express = require('express');
const path = require('path');

const createTestApp = () => {
  jest.resetModules();
  
  const testDb = require('./test-db');
  
  jest.mock('../../database', () => ({
    db: testDb.getDb(),
    initDatabase: testDb.initTestDatabase,
    migrateDatabase: jest.fn().mockResolvedValue(),
    run: testDb.run,
    get: testDb.get,
    all: testDb.all
  }));

  const app = express();
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  const { router: authRouter } = require('../../routes/auth');
  const adminRouter = require('../../routes/admin');
  const guideRouter = require('../../routes/guide');
  const repairRouter = require('../../routes/repair');
  const statsRouter = require('../../routes/stats');

  app.use('/api/auth', authRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api/guide', guideRouter);
  app.use('/api/repair', repairRouter);
  app.use('/api/stats', statsRouter);

  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', message: '留声机预约平台 API 服务正常' });
  });

  return app;
};

module.exports = { createTestApp };
