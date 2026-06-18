const express = require('express');
const { all } = require('../database');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate);

router.get('/appointment-trend', async (req, res) => {
  try {
    const { days = 30 } = req.query;
    const data = await all(`
      SELECT DATE(ts.date) as date, COUNT(a.id) as count
      FROM time_slots ts
      LEFT JOIN appointments a ON ts.id = a.time_slot_id AND a.status NOT IN ('cancelled', 'no_show')
      WHERE julianday('now') - julianday(ts.date) <= ?
        AND ts.date <= DATE('now')
      GROUP BY DATE(ts.date)
      ORDER BY date
    `, [days]);
    res.json(data);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/machine-utilization', async (req, res) => {
  try {
    const data = await all(`
      SELECT m.id, m.name, m.status,
             COUNT(DISTINCT a.id) as appointment_count,
             COUNT(DISTINCT ts.id) as total_slots,
             CASE WHEN COUNT(DISTINCT ts.id) > 0 
                  THEN ROUND(COUNT(DISTINCT a.id) * 100.0 / COUNT(DISTINCT ts.id), 2)
                  ELSE 0 END as utilization_rate
      FROM machines m
      LEFT JOIN time_slots ts ON m.id = ts.machine_id AND julianday('now') - julianday(ts.date) <= 30
      LEFT JOIN appointments a ON ts.id = a.time_slot_id AND a.status NOT IN ('cancelled', 'no_show')
      GROUP BY m.id, m.name, m.status
      ORDER BY utilization_rate DESC
    `);
    res.json(data);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/feedback-tags', async (req, res) => {
  try {
    const feedback = await all(`
      SELECT tags FROM feedback WHERE tags IS NOT NULL AND tags != ''
    `);
    
    const tagCount = {};
    feedback.forEach(f => {
      const tags = f.tags.split(',');
      tags.forEach(tag => {
        const trimmed = tag.trim();
        if (trimmed) {
          tagCount[trimmed] = (tagCount[trimmed] || 0) + 1;
        }
      });
    });

    const result = Object.entries(tagCount)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);

    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/maintenance-list', async (req, res) => {
  try {
    const data = await all(`
      SELECT m.id, m.name, m.model, m.status,
             m.last_maintenance_date,
             m.maintenance_cycle_days,
             julianday('now') - julianday(m.last_maintenance_date) as days_overdue,
             CASE 
               WHEN m.status = 'pending_maintenance' THEN '待维护'
               WHEN m.status = 'disabled' THEN '已停用'
               WHEN m.last_maintenance_date IS NULL THEN '从未维护'
               ELSE '维护超期'
             END as maintenance_status
      FROM machines m
      WHERE m.status IN ('pending_maintenance', 'disabled')
         OR m.last_maintenance_date IS NULL
         OR julianday('now') - julianday(m.last_maintenance_date) > m.maintenance_cycle_days
      ORDER BY 
        CASE m.status 
          WHEN 'pending_maintenance' THEN 1
          WHEN 'disabled' THEN 2
          ELSE 3
        END,
        days_overdue DESC
    `);
    res.json(data);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/frequent-disable', async (req, res) => {
  try {
    const { days = 30, threshold = 3 } = req.query;
    const data = await all(`
      SELECT m.id, m.name, COUNT(mdl.id) as disable_count,
             GROUP_CONCAT(mdl.reason, '|') as reasons
      FROM machine_disable_logs mdl
      JOIN machines m ON mdl.machine_id = m.id
      WHERE julianday('now') - julianday(mdl.disabled_at) <= ?
      GROUP BY m.id, m.name
      HAVING disable_count >= ?
      ORDER BY disable_count DESC
    `, [days, threshold]);
    res.json(data);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/test-runs-failed', async (req, res) => {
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

router.get('/overdue-maintenance', async (req, res) => {
  try {
    const data = await all(`
      SELECT m.id, m.name, m.model,
             m.last_maintenance_date,
             m.maintenance_cycle_days,
             CAST(julianday('now') - julianday(m.last_maintenance_date) AS INTEGER) as days_overdue
      FROM machines m
      WHERE m.last_maintenance_date IS NOT NULL
        AND julianday('now') - julianday(m.last_maintenance_date) > m.maintenance_cycle_days
      ORDER BY days_overdue DESC
    `);
    res.json(data);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/overview', async (req, res) => {
  try {
    const totalMachines = await all('SELECT COUNT(*) as count FROM machines');
    const activeMachines = await all("SELECT COUNT(*) as count FROM machines WHERE status = 'available'");
    const todayAppointments = await all(`
      SELECT COUNT(*) as count FROM appointments a
      JOIN time_slots ts ON a.time_slot_id = ts.id
      WHERE ts.date = DATE('now') AND a.status NOT IN ('cancelled', 'no_show')
    `);
    const todayCancelled = await all(`
      SELECT COUNT(*) as count FROM appointments
      WHERE DATE(cancelled_at) = DATE('now') AND status = 'cancelled'
    `);
    const todayNoShow = await all(`
      SELECT COUNT(*) as count FROM appointments
      WHERE DATE(no_show_at) = DATE('now') AND status = 'no_show'
    `);
    const pendingMaintenance = await all(`
      SELECT COUNT(*) as count FROM machines 
      WHERE status IN ('pending_maintenance', 'disabled')
    `);

    res.json({
      total_machines: totalMachines[0].count,
      active_machines: activeMachines[0].count,
      today_appointments: todayAppointments[0].count,
      today_cancelled: todayCancelled[0].count,
      today_no_show: todayNoShow[0].count,
      pending_maintenance: pendingMaintenance[0].count
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/machines', async (req, res) => {
  try {
    const { status } = req.query;
    let sql = 'SELECT * FROM machines';
    let params = [];
    
    if (status) {
      sql += ' WHERE status = ?';
      params.push(status);
    }
    sql += ' ORDER BY created_at DESC';
    
    const machines = await all(sql, params);
    res.json(machines);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/time-slots/available', async (req, res) => {
  try {
    const { machine_id, date } = req.query;
    const slots = await all(`
      SELECT ts.*, 
             CASE WHEN a.id IS NOT NULL THEN 1 ELSE 0 END as is_booked,
             a.status as appointment_status
      FROM time_slots ts
      LEFT JOIN appointments a ON ts.id = a.time_slot_id AND a.status IN ('booked', 'checked_in')
      WHERE ts.machine_id = ? AND ts.date = ? AND ts.is_active = 1
      ORDER BY ts.start_time
    `, [machine_id, date]);
    res.json(slots);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
