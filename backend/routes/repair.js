const express = require('express');
const { get, all, run } = require('../database');
const { authenticate, requireRole } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate, requireRole('repair', 'admin'));

router.get('/maintenance', async (req, res) => {
  try {
    const { machine_id, type, date_from, date_to } = req.query;
    let sql = `SELECT mr.*, m.name as machine_name, m.model as machine_model,
               u.name as repairer_name
               FROM maintenance_records mr
               JOIN machines m ON mr.machine_id = m.id
               JOIN users u ON mr.repairer_id = u.id
               WHERE 1=1`;
    let params = [];

    if (machine_id) {
      sql += ' AND mr.machine_id = ?';
      params.push(machine_id);
    }
    if (type) {
      sql += ' AND mr.type = ?';
      params.push(type);
    }
    if (date_from) {
      sql += ' AND DATE(mr.created_at) >= ?';
      params.push(date_from);
    }
    if (date_to) {
      sql += ' AND DATE(mr.created_at) <= ?';
      params.push(date_to);
    }
    sql += ' ORDER BY mr.created_at DESC';

    const records = await all(sql, params);
    res.json(records);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/maintenance', async (req, res) => {
  try {
    const { machine_id, type, result, notes } = req.body;

    const result_val = await run(
      `INSERT INTO maintenance_records (machine_id, repairer_id, type, result, notes)
       VALUES (?, ?, ?, ?, ?)`,
      [machine_id, req.user.id, type, result, notes]
    );

    if (type === 'shutdown' && result === 'success') {
      await run(
        'UPDATE machines SET status = ? WHERE id = ?',
        ['pending_maintenance', machine_id]
      );
    } else if (type === 'oil' && result === 'success') {
      await run(
        `UPDATE machines SET status = ?, last_maintenance_date = CURRENT_TIMESTAMP 
         WHERE id = ?`,
        ['recovering', machine_id]
      );
    } else if (type === 'recheck' && result === 'success') {
      await run(
        'UPDATE machines SET status = ? WHERE id = ?',
        ['available', machine_id]
      );
    }

    res.json({ id: result_val.id, message: '维护记录创建成功' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/machines/need-maintenance', async (req, res) => {
  try {
    const machines = await all(`
      SELECT m.*,
             julianday('now') - julianday(m.last_maintenance_date) as days_since_maintenance
      FROM machines m
      WHERE m.status IN ('pending_maintenance', 'disabled')
         OR (m.last_maintenance_date IS NOT NULL 
             AND julianday('now') - julianday(m.last_maintenance_date) > m.maintenance_cycle_days)
         OR m.last_maintenance_date IS NULL
      ORDER BY days_since_maintenance DESC
    `);
    res.json(machines);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/test-runs/failed', async (req, res) => {
  try {
    const { days = 7 } = req.query;
    const records = await all(`
      SELECT m.id, m.name, m.model, COUNT(mr.id) as failed_count,
             GROUP_CONCAT(mr.notes, '|') as notes
      FROM maintenance_records mr
      JOIN machines m ON mr.machine_id = m.id
      WHERE mr.type = 'test_run' 
        AND mr.result = 'failed'
        AND julianday('now') - julianday(mr.created_at) <= ?
      GROUP BY m.id, m.name, m.model
      HAVING failed_count >= 3
      ORDER BY failed_count DESC
    `, [days]);
    res.json(records);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
