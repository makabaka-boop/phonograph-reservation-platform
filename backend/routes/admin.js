const express = require('express');
const { get, all, run } = require('../database');
const { authenticate, requireRole } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate, requireRole('admin'));

router.get('/machines', async (req, res) => {
  try {
    const machines = await all('SELECT * FROM machines ORDER BY created_at DESC');
    res.json(machines);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/machines', async (req, res) => {
  try {
    const { name, model, serial_number, maintenance_cycle_days, description } = req.body;
    const result = await run(
      `INSERT INTO machines (name, model, serial_number, maintenance_cycle_days, description)
       VALUES (?, ?, ?, ?, ?)`,
      [name, model, serial_number, maintenance_cycle_days || 30, description]
    );
    res.json({ id: result.id, message: '机器创建成功' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.put('/machines/:id', async (req, res) => {
  try {
    const { name, model, serial_number, status, maintenance_cycle_days, description } = req.body;
    await run(
      `UPDATE machines SET name = ?, model = ?, serial_number = ?, status = ?, 
       maintenance_cycle_days = ?, description = ? WHERE id = ?`,
      [name, model, serial_number, status, maintenance_cycle_days, description, req.params.id]
    );
    res.json({ message: '机器更新成功' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.delete('/machines/:id', async (req, res) => {
  try {
    await run('DELETE FROM machines WHERE id = ?', [req.params.id]);
    res.json({ message: '机器删除成功' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/time-slots', async (req, res) => {
  try {
    const { machine_id, date } = req.query;
    let sql = `SELECT ts.*, m.name as machine_name 
               FROM time_slots ts 
               JOIN machines m ON ts.machine_id = m.id WHERE 1=1`;
    let params = [];
    
    if (machine_id) {
      sql += ' AND ts.machine_id = ?';
      params.push(machine_id);
    }
    if (date) {
      sql += ' AND ts.date = ?';
      params.push(date);
    }
    sql += ' ORDER BY ts.date, ts.start_time';
    
    const slots = await all(sql, params);
    res.json(slots);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/time-slots', async (req, res) => {
  try {
    const { machine_id, date, start_time, end_time } = req.body;
    const result = await run(
      `INSERT INTO time_slots (machine_id, date, start_time, end_time)
       VALUES (?, ?, ?, ?)`,
      [machine_id, date, start_time, end_time]
    );
    res.json({ id: result.id, message: '时段创建成功' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/time-slots/batch', async (req, res) => {
  try {
    const { machine_id, start_date, end_date, slots } = req.body;
    const start = new Date(start_date);
    const end = new Date(end_date);
    const createdSlots = [];

    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      const dateStr = d.toISOString().split('T')[0];
      for (const slot of slots) {
        const result = await run(
          `INSERT INTO time_slots (machine_id, date, start_time, end_time)
           VALUES (?, ?, ?, ?)`,
          [machine_id, dateStr, slot.start_time, slot.end_time]
        );
        createdSlots.push(result.id);
      }
    }
    res.json({ count: createdSlots.length, message: '批量创建时段成功' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.delete('/time-slots/:id', async (req, res) => {
  try {
    await run('DELETE FROM time_slots WHERE id = ?', [req.params.id]);
    res.json({ message: '时段删除成功' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/rules', async (req, res) => {
  try {
    const rules = await all('SELECT * FROM system_rules');
    res.json(rules);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.put('/rules/:key', async (req, res) => {
  try {
    const { rule_value, description } = req.body;
    const existing = await get('SELECT id FROM system_rules WHERE rule_key = ?', [req.params.key]);
    
    if (existing) {
      await run(
        'UPDATE system_rules SET rule_value = ?, description = ?, updated_at = CURRENT_TIMESTAMP WHERE rule_key = ?',
        [rule_value, description, req.params.key]
      );
    } else {
      await run(
        'INSERT INTO system_rules (rule_key, rule_value, description) VALUES (?, ?, ?)',
        [req.params.key, rule_value, description]
      );
    }
    res.json({ message: '规则更新成功' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/users', async (req, res) => {
  try {
    const users = await all('SELECT id, username, name, role, created_at FROM users ORDER BY created_at DESC');
    res.json(users);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
