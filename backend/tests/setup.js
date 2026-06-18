const express = require('express');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const sqlite3 = require('sqlite3').verbose();
const { JWT_SECRET } = require('../middleware/auth');

const testDb = new sqlite3.Database(':memory:');

const run = (sql, params = []) => {
  return new Promise((resolve, reject) => {
    testDb.run(sql, params, function(err) {
      if (err) reject(err);
      else resolve({ id: this.lastID, changes: this.changes });
    });
  });
};

const get = (sql, params = []) => {
  return new Promise((resolve, reject) => {
    testDb.get(sql, params, (err, row) => {
      if (err) reject(err);
      else resolve(row);
    });
  });
};

const all = (sql, params = []) => {
  return new Promise((resolve, reject) => {
    testDb.all(sql, params, (err, rows) => {
      if (err) reject(err);
      else resolve(rows);
    });
  });
};

const initDatabase = () => {
  return new Promise((resolve, reject) => {
    testDb.serialize(() => {
      testDb.run(`CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT UNIQUE NOT NULL,
        password TEXT NOT NULL,
        role TEXT NOT NULL CHECK(role IN ('admin', 'guide', 'repair')),
        name TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )`);
      testDb.run(`CREATE TABLE IF NOT EXISTS machines (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        model TEXT,
        serial_number TEXT UNIQUE,
        status TEXT NOT NULL DEFAULT 'available' CHECK(status IN ('available', 'booked', 'in_use', 'pending_maintenance', 'disabled', 'recovering')),
        maintenance_cycle_days INTEGER DEFAULT 30,
        last_maintenance_date DATETIME,
        description TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )`);
      testDb.run(`CREATE TABLE IF NOT EXISTS time_slots (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        machine_id INTEGER NOT NULL,
        date TEXT NOT NULL,
        start_time TEXT NOT NULL,
        end_time TEXT NOT NULL,
        is_active BOOLEAN DEFAULT 1,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (machine_id) REFERENCES machines(id)
      )`);
      testDb.run(`CREATE TABLE IF NOT EXISTS appointments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        machine_id INTEGER NOT NULL,
        time_slot_id INTEGER NOT NULL,
        visitor_name TEXT NOT NULL,
        visitor_phone TEXT,
        visitor_count INTEGER DEFAULT 1,
        status TEXT NOT NULL DEFAULT 'booked' CHECK(status IN ('booked', 'checked_in', 'cancelled', 'no_show', 'completed')),
        audio_clip TEXT,
        guide_id INTEGER,
        cancel_reason TEXT,
        cancelled_at DATETIME,
        no_show_at DATETIME,
        checked_in_at DATETIME,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (machine_id) REFERENCES machines(id),
        FOREIGN KEY (time_slot_id) REFERENCES time_slots(id),
        FOREIGN KEY (guide_id) REFERENCES users(id)
      )`);
      testDb.run(`CREATE TABLE IF NOT EXISTS maintenance_records (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        machine_id INTEGER NOT NULL,
        repairer_id INTEGER NOT NULL,
        type TEXT NOT NULL CHECK(type IN ('test_run', 'oil', 'shutdown', 'recheck')),
        result TEXT NOT NULL CHECK(result IN ('success', 'failed', 'pending')),
        notes TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (machine_id) REFERENCES machines(id),
        FOREIGN KEY (repairer_id) REFERENCES users(id)
      )`);
      testDb.run(`CREATE TABLE IF NOT EXISTS feedback (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        machine_id INTEGER NOT NULL,
        appointment_id INTEGER,
        guide_id INTEGER,
        rating INTEGER CHECK(rating BETWEEN 1 AND 5),
        tags TEXT,
        comment TEXT,
        visitor_name TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (machine_id) REFERENCES machines(id),
        FOREIGN KEY (appointment_id) REFERENCES appointments(id),
        FOREIGN KEY (guide_id) REFERENCES users(id)
      )`);
      testDb.run(`CREATE TABLE IF NOT EXISTS machine_disable_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        machine_id INTEGER NOT NULL,
        guide_id INTEGER,
        reason TEXT,
        disabled_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        reenabled_at DATETIME,
        FOREIGN KEY (machine_id) REFERENCES machines(id),
        FOREIGN KEY (guide_id) REFERENCES users(id)
      )`);
      testDb.run(`CREATE TABLE IF NOT EXISTS system_rules (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        rule_key TEXT UNIQUE NOT NULL,
        rule_value TEXT NOT NULL,
        description TEXT,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )`, (err) => {
        if (err) reject(err);
        else resolve();
      });
    });
  });
};

const migrateDatabase = async () => {
  const rows = await new Promise((resolve, reject) => {
    testDb.all("PRAGMA table_info(appointments)", (err, rows) => {
      if (err) reject(err);
      else resolve(rows || []);
    });
  });
  const columns = rows.map(row => row.name);
  const migrations = [];
  if (!columns.includes('cancel_reason')) {
    migrations.push("ALTER TABLE appointments ADD COLUMN cancel_reason TEXT");
  }
  if (!columns.includes('cancelled_at')) {
    migrations.push("ALTER TABLE appointments ADD COLUMN cancelled_at DATETIME");
  }
  if (!columns.includes('no_show_at')) {
    migrations.push("ALTER TABLE appointments ADD COLUMN no_show_at DATETIME");
  }
  for (const sql of migrations) {
    await run(sql);
  }
};

const generateToken = (user) => {
  return jwt.sign(
    { id: user.id, username: user.username, role: user.role, name: user.name },
    JWT_SECRET,
    { expiresIn: '24h' }
  );
};

const initTestData = async () => {
  const adminPassword = await bcrypt.hash('admin123', 10);
  const guidePassword = await bcrypt.hash('guide123', 10);
  const repairPassword = await bcrypt.hash('repair123', 10);

  await run('INSERT INTO users (username, password, role, name) VALUES (?, ?, ?, ?)', ['admin', adminPassword, 'admin', '系统管理员']);
  await run('INSERT INTO users (username, password, role, name) VALUES (?, ?, ?, ?)', ['guide', guidePassword, 'guide', '讲解员小王']);
  await run('INSERT INTO users (username, password, role, name) VALUES (?, ?, ?, ?)', ['repair', repairPassword, 'repair', '修护师老李']);

  await run(
    'INSERT INTO machines (name, model, serial_number, maintenance_cycle_days, description) VALUES (?, ?, ?, ?, ?)',
    ['胜利牌留声机 Model A', 'Victrola VV-XI', 'VIC-2024-001', 30, '1920年代美国产经典留声机']
  );
  await run(
    'INSERT INTO machines (name, model, serial_number, maintenance_cycle_days, description) VALUES (?, ?, ?, ?, ?)',
    ['哥伦比亚留声机', 'Columbia Grafonola', 'COL-2024-002', 25, '哥伦比亚公司生产的手摇留声机']
  );
};

const createTestApp = () => {
  jest.resetModules();

  jest.doMock('../database', () => ({
    db: testDb,
    initDatabase,
    migrateDatabase,
    run,
    get,
    all
  }));

  const app = express();
  app.use(cors());
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  const { router: authRouter } = require('../routes/auth');
  const adminRouter = require('../routes/admin');
  const guideRouter = require('../routes/guide');
  const repairRouter = require('../routes/repair');
  const statsRouter = require('../routes/stats');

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

module.exports = {
  testDb,
  run,
  get,
  all,
  initDatabase,
  migrateDatabase,
  generateToken,
  initTestData,
  createTestApp
};
