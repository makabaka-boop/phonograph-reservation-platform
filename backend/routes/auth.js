const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { get, run } = require('../database');
const { JWT_SECRET } = require('../middleware/auth');

const router = express.Router();

router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    
    const user = await get('SELECT * FROM users WHERE username = ?', [username]);
    
    if (!user) {
      return res.status(401).json({ error: '用户名或密码错误' });
    }

    const isValidPassword = await bcrypt.compare(password, user.password);
    
    if (!isValidPassword) {
      return res.status(401).json({ error: '用户名或密码错误' });
    }

    const token = jwt.sign(
      { id: user.id, username: user.username, role: user.role, name: user.name },
      JWT_SECRET,
      { expiresIn: '24h' }
    );

    res.json({
      token,
      user: {
        id: user.id,
        username: user.username,
        role: user.role,
        name: user.name
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

const initDefaultUsers = async () => {
  const adminExists = await get('SELECT id FROM users WHERE username = ?', ['admin']);
  if (adminExists) return;

  const adminPassword = await bcrypt.hash('admin123', 10);
  const guidePassword = await bcrypt.hash('guide123', 10);
  const repairPassword = await bcrypt.hash('repair123', 10);

  await run(
    'INSERT INTO users (username, password, role, name) VALUES (?, ?, ?, ?)',
    ['admin', adminPassword, 'admin', '系统管理员']
  );
  
  await run(
    'INSERT INTO users (username, password, role, name) VALUES (?, ?, ?, ?)',
    ['guide', guidePassword, 'guide', '讲解员小王']
  );
  
  await run(
    'INSERT INTO users (username, password, role, name) VALUES (?, ?, ?, ?)',
    ['repair', repairPassword, 'repair', '修护师老李']
  );
};

module.exports = { router, initDefaultUsers };
