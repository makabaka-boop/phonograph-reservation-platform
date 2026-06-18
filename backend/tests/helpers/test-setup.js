const path = require('path');
const fs = require('fs');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');

const JWT_SECRET = process.env.JWT_SECRET || 'gramophone_secret_key_2024';

const createTestApp = (routePath) => {
  const testDbPath = path.join(__dirname, '..', 'test.db');
  if (fs.existsSync(testDbPath)) {
    fs.unlinkSync(testDbPath);
  }

  jest.resetModules();

  jest.mock('../../database', () => {
    const sqlite3 = jest.requireActual('sqlite3').verbose();
    const path = require('path');
    const testDbPath = path.join(__dirname, '..', 'test.db');
    const db = new sqlite3.Database(testDbPath);

    const run = (sql, params = []) => {
      return new Promise((resolve, reject) => {
        db.run(sql, params, function(err) {
          if (err) reject(err);
          else resolve({ id: this.lastID, changes: this.changes });
        });
      });
    };

    const get = (sql, params = []) => {
      return new Promise((resolve, reject) => {
        db.get(sql, params, (err, row) => {
          if (err) reject(err);
          else resolve(row);
        });
      });
    };

    const all = (sql, params = []) => {
      return new Promise((resolve, reject) => {
        db.all(sql, params, (err, rows) => {
          if (err) reject(err);
          else resolve(rows);
        });
      });
    };

    const initDatabase = () => {
      return new Promise((resolve, reject) => {
        db.serialize(() => {
          db.run(`CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            password TEXT NOT NULL,
            role TEXT NOT NULL CHECK(role IN ('admin', 'guide', 'repair')),
            name TEXT NOT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
          )`);
          db.run(`CREATE TABLE IF NOT EXISTS machines (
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
          db.run(`CREATE TABLE IF NOT EXISTS time_slots (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            machine_id INTEGER NOT NULL,
            date TEXT NOT NULL,
            start_time TEXT NOT NULL,
            end_time TEXT NOT NULL,
            is_active BOOLEAN DEFAULT 1,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (machine_id) REFERENCES machines(id)
          )`);
          db.run(`CREATE TABLE IF NOT EXISTS appointments (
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
          db.run(`CREATE TABLE IF NOT EXISTS maintenance_records (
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
          db.run(`CREATE TABLE IF NOT EXISTS feedback (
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
          db.run(`CREATE TABLE IF NOT EXISTS machine_disable_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            machine_id INTEGER NOT NULL,
            guide_id INTEGER,
            reason TEXT,
            disabled_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            reenabled_at DATETIME,
            FOREIGN KEY (machine_id) REFERENCES machines(id),
            FOREIGN KEY (guide_id) REFERENCES users(id)
          )`);
          db.run(`CREATE TABLE IF NOT EXISTS system_rules (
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

    return {
      db,
      initDatabase,
      migrateDatabase: jest.fn().mockResolvedValue(),
      run,
      get,
      all
    };
  });

  const express = require('express');
  const app = express();
  app.use(express.json());

  const routerModule = require(routePath);
  const router = routerModule.default || routerModule.router || routerModule;
  const apiPath = routePath.includes('admin') ? '/api/admin' :
                   routePath.includes('guide') ? '/api/guide' :
                   routePath.includes('repair') ? '/api/repair' :
                   routePath.includes('stats') ? '/api/stats' :
                   routePath.includes('auth') ? '/api/auth' : '/api';

  app.use(apiPath, router);

  const db = require('../../database');

  return { app, db, apiPath };
};

const cleanupTestDb = () => {
  const testDbPath = path.join(__dirname, '..', 'test.db');
  if (fs.existsSync(testDbPath)) {
    fs.unlinkSync(testDbPath);
  }
};

const generateToken = (user) => {
  return jwt.sign(
    { id: user.id, username: user.username, role: user.role, name: user.name },
    JWT_SECRET,
    { expiresIn: '1h' }
  );
};

const createUser = async (db, username, role, name, password = 'test123') => {
  const hashedPassword = await bcrypt.hash(password, 10);
  const result = await db.run(
    'INSERT INTO users (username, password, role, name) VALUES (?, ?, ?, ?)',
    [username, hashedPassword, role, name]
  );
  const user = { id: result.id, username, role, name };
  return { user, token: generateToken(user) };
};

const createMachine = async (db, overrides = {}) => {
  const defaults = {
    name: '测试留声机',
    model: 'Test Model',
    serial_number: `TEST-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
    status: 'available',
    maintenance_cycle_days: 30,
    description: '测试用留声机'
  };
  const data = { ...defaults, ...overrides };
  const result = await db.run(
    'INSERT INTO machines (name, model, serial_number, status, maintenance_cycle_days, description) VALUES (?, ?, ?, ?, ?, ?)',
    [data.name, data.model, data.serial_number, data.status, data.maintenance_cycle_days, data.description]
  );
  return { id: result.id, ...data };
};

const createTimeSlot = async (db, machine_id, date = '2099-12-31', start_time = '09:00', end_time = '10:00') => {
  const result = await db.run(
    'INSERT INTO time_slots (machine_id, date, start_time, end_time) VALUES (?, ?, ?, ?)',
    [machine_id, date, start_time, end_time]
  );
  return { id: result.id, machine_id, date, start_time, end_time };
};

const getFutureDate = (daysFromNow = 1) => {
  const date = new Date();
  date.setDate(date.getDate() + daysFromNow);
  return date.toISOString().split('T')[0];
};

const getPastDate = (daysAgo = 1) => {
  const date = new Date();
  date.setDate(date.getDate() - daysAgo);
  return date.toISOString().split('T')[0];
};

module.exports = {
  createTestApp,
  cleanupTestDb,
  generateToken,
  createUser,
  createMachine,
  createTimeSlot,
  getFutureDate,
  getPastDate,
  JWT_SECRET
};
