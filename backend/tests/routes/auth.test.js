const request = require('supertest');
const bcrypt = require('bcryptjs');
const path = require('path');
const fs = require('fs');

describe('Auth Routes', () => {
  let app;
  let testDb;

  const setupTestDb = () => {
    const testDbPath = path.join(__dirname, '..', 'test.db');
    if (fs.existsSync(testDbPath)) {
      fs.unlinkSync(testDbPath);
    }

    jest.resetModules();
    
    jest.mock('../../database', () => {
      const sqlite3 = jest.requireActual('sqlite3').verbose();
      const testDbPath = require('path').join(__dirname, '..', 'test.db');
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
    app = express();
    app.use(express.json());

    const { router: authRouter } = require('../../routes/auth');
    app.use('/api/auth', authRouter);

    return require('../../database');
  };

  const cleanupTestDb = () => {
    const testDbPath = path.join(__dirname, '..', 'test.db');
    if (fs.existsSync(testDbPath)) {
      fs.unlinkSync(testDbPath);
    }
  };

  beforeEach(async () => {
    testDb = setupTestDb();
    await testDb.initDatabase();
  });

  afterEach(() => {
    cleanupTestDb();
  });

  describe('POST /api/auth/login', () => {
    beforeEach(async () => {
      const hashedPassword = await bcrypt.hash('password123', 10);
      await testDb.run(
        'INSERT INTO users (username, password, role, name) VALUES (?, ?, ?, ?)',
        ['testuser', hashedPassword, 'admin', 'Test User']
      );
    });

    it('should login successfully with correct credentials', async () => {
      const response = await request(app)
        .post('/api/auth/login')
        .send({ username: 'testuser', password: 'password123' });

      expect(response.status).toBe(200);
      expect(response.body.token).toBeDefined();
      expect(response.body.user).toBeDefined();
      expect(response.body.user.username).toBe('testuser');
      expect(response.body.user.role).toBe('admin');
      expect(response.body.user.name).toBe('Test User');
      expect(response.body.user.password).toBeUndefined();
    });

    it('should return 401 with wrong username', async () => {
      const response = await request(app)
        .post('/api/auth/login')
        .send({ username: 'nonexistent', password: 'password123' });

      expect(response.status).toBe(401);
      expect(response.body.error).toBe('用户名或密码错误');
      expect(response.body.token).toBeUndefined();
    });

    it('should return 401 with wrong password', async () => {
      const response = await request(app)
        .post('/api/auth/login')
        .send({ username: 'testuser', password: 'wrongpassword' });

      expect(response.status).toBe(401);
      expect(response.body.error).toBe('用户名或密码错误');
      expect(response.body.token).toBeUndefined();
    });

    it('should return JWT token with correct structure', async () => {
      const response = await request(app)
        .post('/api/auth/login')
        .send({ username: 'testuser', password: 'password123' });

      const tokenParts = response.body.token.split('.');
      expect(tokenParts.length).toBe(3);
    });

    it('should handle empty request body', async () => {
      const response = await request(app)
        .post('/api/auth/login')
        .send({});

      expect(response.status).toBe(401);
    });

    it('should work for guide role user', async () => {
      const hashedPassword = await bcrypt.hash('guidepass', 10);
      await testDb.run(
        'INSERT INTO users (username, password, role, name) VALUES (?, ?, ?, ?)',
        ['guideuser', hashedPassword, 'guide', 'Guide User']
      );

      const response = await request(app)
        .post('/api/auth/login')
        .send({ username: 'guideuser', password: 'guidepass' });

      expect(response.status).toBe(200);
      expect(response.body.user.role).toBe('guide');
    });

    it('should work for repair role user', async () => {
      const hashedPassword = await bcrypt.hash('repairpass', 10);
      await testDb.run(
        'INSERT INTO users (username, password, role, name) VALUES (?, ?, ?, ?)',
        ['repairuser', hashedPassword, 'repair', 'Repair User']
      );

      const response = await request(app)
        .post('/api/auth/login')
        .send({ username: 'repairuser', password: 'repairpass' });

      expect(response.status).toBe(200);
      expect(response.body.user.role).toBe('repair');
    });
  });

  describe('initDefaultUsers', () => {
    it('should create default users when none exist', async () => {
      await testDb.run('DELETE FROM users');
      
      const { initDefaultUsers } = require('../../routes/auth');
      await initDefaultUsers();

      const admin = await testDb.get('SELECT * FROM users WHERE username = ?', ['admin']);
      const guide = await testDb.get('SELECT * FROM users WHERE username = ?', ['guide']);
      const repair = await testDb.get('SELECT * FROM users WHERE username = ?', ['repair']);

      expect(admin).toBeDefined();
      expect(admin.role).toBe('admin');
      expect(guide).toBeDefined();
      expect(guide.role).toBe('guide');
      expect(repair).toBeDefined();
      expect(repair.role).toBe('repair');
    });

    it('should not create duplicate users if admin already exists', async () => {
      await testDb.run('DELETE FROM users');
      const hashedPassword = await bcrypt.hash('existingpass', 10);
      await testDb.run(
        'INSERT INTO users (username, password, role, name) VALUES (?, ?, ?, ?)',
        ['admin', hashedPassword, 'admin', 'Existing Admin']
      );

      const { initDefaultUsers } = require('../../routes/auth');
      await initDefaultUsers();

      const adminCount = await testDb.get('SELECT COUNT(*) as count FROM users WHERE username = ?', ['admin']);
      expect(adminCount.count).toBe(1);
    });
  });
});
