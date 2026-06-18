const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { run } = require('./test-db');
const { JWT_SECRET } = require('../../middleware/auth');

const createTestUser = async (username, role, name, password = 'test123') => {
  const hashedPassword = await bcrypt.hash(password, 10);
  const result = await run(
    'INSERT INTO users (username, password, role, name) VALUES (?, ?, ?, ?)',
    [username, hashedPassword, role, name]
  );
  return {
    id: result.id,
    username,
    role,
    name
  };
};

const generateToken = (user) => {
  return jwt.sign(
    { id: user.id, username: user.username, role: user.role, name: user.name },
    JWT_SECRET,
    { expiresIn: '1h' }
  );
};

const createTestMachine = async (overrides = {}) => {
  const defaults = {
    name: '测试留声机',
    model: 'Test Model',
    serial_number: `TEST-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
    status: 'available',
    maintenance_cycle_days: 30,
    description: '测试用留声机'
  };
  const data = { ...defaults, ...overrides };
  const result = await run(
    'INSERT INTO machines (name, model, serial_number, status, maintenance_cycle_days, description) VALUES (?, ?, ?, ?, ?, ?)',
    [data.name, data.model, data.serial_number, data.status, data.maintenance_cycle_days, data.description]
  );
  return { id: result.id, ...data };
};

const createTestTimeSlot = async (machine_id, date, start_time = '09:00', end_time = '10:00') => {
  const result = await run(
    'INSERT INTO time_slots (machine_id, date, start_time, end_time) VALUES (?, ?, ?, ?)',
    [machine_id, date, start_time, end_time]
  );
  return { id: result.id, machine_id, date, start_time, end_time };
};

const createTestAppointment = async (overrides = {}) => {
  const defaults = {
    machine_id: 1,
    time_slot_id: 1,
    visitor_name: '测试访客',
    visitor_phone: '13800138000',
    visitor_count: 2,
    status: 'booked'
  };
  const data = { ...defaults, ...overrides };
  const result = await run(
    'INSERT INTO appointments (machine_id, time_slot_id, visitor_name, visitor_phone, visitor_count, status) VALUES (?, ?, ?, ?, ?, ?)',
    [data.machine_id, data.time_slot_id, data.visitor_name, data.visitor_phone, data.visitor_count, data.status]
  );
  return { id: result.id, ...data };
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
  createTestUser,
  generateToken,
  createTestMachine,
  createTestTimeSlot,
  createTestAppointment,
  getFutureDate,
  getPastDate
};
