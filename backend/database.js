const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const dbPath = path.join(__dirname, 'database.db');
const db = new sqlite3.Database(dbPath);

const migrateDatabase = () => {
  return new Promise((resolve, reject) => {
    db.serialize(() => {
      db.all("PRAGMA table_info(appointments)", (err, rows) => {
        if (err) {
          reject(err);
          return;
        }
        const columns = (rows || []).map(row => row.name);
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
        if (migrations.length === 0) {
          resolve();
          return;
        }
        let completed = 0;
        migrations.forEach(sql => {
          db.run(sql, (err) => {
            if (err) {
              reject(err);
              return;
            }
            completed++;
            if (completed === migrations.length) {
              resolve();
            }
          });
        });
      });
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

module.exports = { db, initDatabase, migrateDatabase, run, get, all };
