const express = require('express');
const { get, all, run } = require('../database');
const { authenticate, requireRole } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate, requireRole('guide', 'admin'));

router.get('/appointments', async (req, res) => {
  try {
    const { date, machine_id, status } = req.query;
    let sql = `SELECT a.*, m.name as machine_name, m.model as machine_model,
               ts.date, ts.start_time, ts.end_time,
               u.name as guide_name
               FROM appointments a
               JOIN machines m ON a.machine_id = m.id
               JOIN time_slots ts ON a.time_slot_id = ts.id
               LEFT JOIN users u ON a.guide_id = u.id
               WHERE 1=1`;
    let params = [];

    if (date) {
      sql += ' AND ts.date = ?';
      params.push(date);
    }
    if (machine_id) {
      sql += ' AND a.machine_id = ?';
      params.push(machine_id);
    }
    if (status) {
      sql += ' AND a.status = ?';
      params.push(status);
    }
    sql += ' ORDER BY ts.date, ts.start_time';

    const appointments = await all(sql, params);
    res.json(appointments);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/appointments', async (req, res) => {
  try {
    const { machine_id, time_slot_id, visitor_name, visitor_phone, visitor_count } = req.body;

    const machine = await get('SELECT status FROM machines WHERE id = ?', [machine_id]);
    if (!machine) {
      return res.status(400).json({ error: '机器不存在' });
    }
    if (['disabled', 'pending_maintenance'].includes(machine.status)) {
      return res.status(400).json({ error: '该机器当前不可预约（状态：' + machine.status + '）' });
    }

    const existing = await get(
      `SELECT id FROM appointments 
       WHERE machine_id = ? AND time_slot_id = ? AND status IN ('booked', 'checked_in')`,
      [machine_id, time_slot_id]
    );

    if (existing) {
      return res.status(400).json({ error: '该时段已被预约' });
    }

    const targetSlot = await get(
      'SELECT date, start_time, end_time FROM time_slots WHERE id = ?',
      [time_slot_id]
    );

    if (targetSlot) {
      const overlap = await get(
        `SELECT a.id FROM appointments a
         JOIN time_slots ts ON a.time_slot_id = ts.id
         WHERE a.machine_id = ? AND ts.date = ? AND a.status IN ('booked', 'checked_in')
           AND ts.start_time < ? AND ts.end_time > ?`,
        [machine_id, targetSlot.date, targetSlot.end_time, targetSlot.start_time]
      );

      if (overlap) {
        return res.status(400).json({ error: '该机器在该时间段已有预约，存在时间重叠' });
      }
    }

    const result = await run(
      `INSERT INTO appointments (machine_id, time_slot_id, visitor_name, visitor_phone, visitor_count)
       VALUES (?, ?, ?, ?, ?)`,
      [machine_id, time_slot_id, visitor_name, visitor_phone, visitor_count || 1]
    );

    await run(
      'UPDATE machines SET status = ? WHERE id = ? AND status = ?',
      ['booked', machine_id, 'available']
    );

    res.json({ id: result.id, message: '预约成功' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.put('/appointments/:id/checkin', async (req, res) => {
  try {
    const appointment = await get('SELECT * FROM appointments WHERE id = ?', [req.params.id]);
    if (!appointment) {
      return res.status(404).json({ error: '预约不存在' });
    }

    await run(
      `UPDATE appointments SET status = 'checked_in', guide_id = ?, checked_in_at = CURRENT_TIMESTAMP 
       WHERE id = ?`,
      [req.user.id, req.params.id]
    );

    await run(
      'UPDATE machines SET status = ? WHERE id = ?',
      ['in_use', appointment.machine_id]
    );

    res.json({ message: '到场登记成功' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.put('/appointments/:id/complete', async (req, res) => {
  try {
    const { audio_clip } = req.body;
    const appointment = await get('SELECT * FROM appointments WHERE id = ?', [req.params.id]);
    if (!appointment) {
      return res.status(404).json({ error: '预约不存在' });
    }

    await run(
      `UPDATE appointments SET status = 'completed', audio_clip = ? WHERE id = ?`,
      [audio_clip, req.params.id]
    );

    const hasPending = await get(
      `SELECT id FROM appointments 
       WHERE machine_id = ? AND status IN ('booked', 'checked_in') AND id != ?`,
      [appointment.machine_id, req.params.id]
    );

    if (!hasPending) {
      await run(
        'UPDATE machines SET status = ? WHERE id = ? AND status = ?',
        ['available', appointment.machine_id, 'in_use']
      );
    }

    res.json({ message: '体验完成' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.put('/appointments/:id/cancel', async (req, res) => {
  try {
    const { cancel_reason } = req.body;
    const appointment = await get(
      `SELECT a.*, ts.date, ts.start_time
       FROM appointments a
       JOIN time_slots ts ON a.time_slot_id = ts.id
       WHERE a.id = ?`,
      [req.params.id]
    );
    if (!appointment) {
      return res.status(404).json({ error: '预约不存在' });
    }
    if (appointment.status !== 'booked') {
      return res.status(400).json({ error: '只能取消状态为"已预约"的记录' });
    }

    const now = new Date();
    const appointmentStart = new Date(`${appointment.date}T${appointment.start_time}`);
    if (now >= appointmentStart) {
      return res.status(400).json({ error: '预约已过开始时间，不可取消' });
    }

    if (!cancel_reason || !cancel_reason.trim()) {
      return res.status(400).json({ error: '请填写取消原因' });
    }

    await run(
      `UPDATE appointments SET status = 'cancelled', cancel_reason = ?, cancelled_at = CURRENT_TIMESTAMP, guide_id = ? WHERE id = ?`,
      [cancel_reason.trim(), req.user.id, req.params.id]
    );

    const hasPending = await get(
      `SELECT id FROM appointments 
       WHERE machine_id = ? AND status IN ('booked', 'checked_in') AND id != ?`,
      [appointment.machine_id, req.params.id]
    );

    if (!hasPending) {
      await run(
        'UPDATE machines SET status = ? WHERE id = ? AND status = ?',
        ['available', appointment.machine_id, 'booked']
      );
    }

    res.json({ message: '预约已取消' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.put('/appointments/:id/no-show', async (req, res) => {
  try {
    const appointment = await get(
      `SELECT a.*, ts.date, ts.end_time 
       FROM appointments a 
       JOIN time_slots ts ON a.time_slot_id = ts.id 
       WHERE a.id = ?`,
      [req.params.id]
    );
    if (!appointment) {
      return res.status(404).json({ error: '预约不存在' });
    }
    if (appointment.status !== 'booked') {
      return res.status(400).json({ error: '只能对状态为"已预约"的记录标记未到场' });
    }

    const now = new Date();
    const appointmentEnd = new Date(`${appointment.date}T${appointment.end_time}`);
    if (now < appointmentEnd) {
      return res.status(400).json({ error: '预约时段尚未结束，不能标记未到场' });
    }

    await run(
      `UPDATE appointments SET status = 'no_show', no_show_at = CURRENT_TIMESTAMP, guide_id = ? WHERE id = ?`,
      [req.user.id, req.params.id]
    );

    const hasPending = await get(
      `SELECT id FROM appointments 
       WHERE machine_id = ? AND status IN ('booked', 'checked_in') AND id != ?`,
      [appointment.machine_id, req.params.id]
    );

    if (!hasPending) {
      await run(
        'UPDATE machines SET status = ? WHERE id = ? AND status = ?',
        ['available', appointment.machine_id, 'booked']
      );
    }

    res.json({ message: '已标记为未到场' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/machines/:id/disable', async (req, res) => {
  try {
    const { reason } = req.body;
    
    await run(
      'UPDATE machines SET status = ? WHERE id = ?',
      ['disabled', req.params.id]
    );

    await run(
      `INSERT INTO machine_disable_logs (machine_id, guide_id, reason)
       VALUES (?, ?, ?)`,
      [req.params.id, req.user.id, reason]
    );

    res.json({ message: '机器已临时停用' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/machines/:id/enable', async (req, res) => {
  try {
    await run(
      'UPDATE machines SET status = ? WHERE id = ?',
      ['available', req.params.id]
    );

    await run(
      `UPDATE machine_disable_logs SET reenabled_at = CURRENT_TIMESTAMP 
       WHERE machine_id = ? AND reenabled_at IS NULL`,
      [req.params.id]
    );

    res.json({ message: '机器已恢复使用' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/feedback', async (req, res) => {
  try {
    const { machine_id, appointment_id, rating, tags, comment, visitor_name } = req.body;
    const result = await run(
      `INSERT INTO feedback (machine_id, appointment_id, guide_id, rating, tags, comment, visitor_name)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [machine_id, appointment_id, req.user.id, rating, tags, comment, visitor_name]
    );
    res.json({ id: result.id, message: '反馈提交成功' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/feedback', async (req, res) => {
  try {
    const { machine_id, date_from, date_to } = req.query;
    let sql = `SELECT f.*, m.name as machine_name, u.name as guide_name
               FROM feedback f
               JOIN machines m ON f.machine_id = m.id
               LEFT JOIN users u ON f.guide_id = u.id
               WHERE 1=1`;
    let params = [];

    if (machine_id) {
      sql += ' AND f.machine_id = ?';
      params.push(machine_id);
    }
    if (date_from) {
      sql += ' AND DATE(f.created_at) >= ?';
      params.push(date_from);
    }
    if (date_to) {
      sql += ' AND DATE(f.created_at) <= ?';
      params.push(date_to);
    }
    sql += ' ORDER BY f.created_at DESC';

    const feedback = await all(sql, params);
    res.json(feedback);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
