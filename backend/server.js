require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const { initDatabase, migrateDatabase } = require('./database');
const { router: authRouter, initDefaultUsers } = require('./routes/auth');
const adminRouter = require('./routes/admin');
const guideRouter = require('./routes/guide');
const repairRouter = require('./routes/repair');
const statsRouter = require('./routes/stats');

const app = express();
const PORT = process.env.PORT || 8103;

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use('/api/auth', authRouter);
app.use('/api/admin', adminRouter);
app.use('/api/guide', guideRouter);
app.use('/api/repair', repairRouter);
app.use('/api/stats', statsRouter);

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: '留声机预约平台 API 服务正常' });
});

const initSampleData = async () => {
  const { run, get } = require('./database');
  
  const machineCount = await get('SELECT COUNT(*) as count FROM machines');
  if (machineCount.count === 0) {
    const machines = [
      { name: '胜利牌留声机 Model A', model: 'Victrola VV-XI', serial_number: 'VIC-2024-001', maintenance_cycle_days: 30, description: '1920年代美国产经典留声机' },
      { name: '哥伦比亚留声机', model: 'Columbia Grafonola', serial_number: 'COL-2024-002', maintenance_cycle_days: 25, description: '哥伦比亚公司生产的手摇留声机' },
      { name: '爱迪生钻石唱机', model: 'Edison Diamond Disc', serial_number: 'EDE-2024-003', maintenance_cycle_days: 35, description: '爱迪生发明的钻石唱针留声机' },
      { name: '百代唱机', model: 'Pathé Actuelle', serial_number: 'PAT-2024-004', maintenance_cycle_days: 30, description: '法国百代公司生产的立式唱机' },
      { name: 'HMV 大师唱机', model: 'HMV Model 103', serial_number: 'HMV-2024-005', maintenance_cycle_days: 28, description: '英国HMV公司的经典型号' }
    ];

    for (const m of machines) {
      await run(
        'INSERT INTO machines (name, model, serial_number, maintenance_cycle_days, description) VALUES (?, ?, ?, ?, ?)',
        [m.name, m.model, m.serial_number, m.maintenance_cycle_days, m.description]
      );
    }
    console.log('示例机器数据已创建');
  }
};

const startServer = async () => {
  try {
    await initDatabase();
    console.log('数据库初始化完成');
    
    await migrateDatabase();
    console.log('数据库迁移完成');
    
    await initDefaultUsers();
    console.log('默认用户已创建');
    
    await initSampleData();
    
    app.listen(PORT, () => {
      console.log(`服务器运行在 http://localhost:${PORT}`);
    });
  } catch (error) {
    console.error('服务器启动失败:', error);
    process.exit(1);
  }
};

startServer();
