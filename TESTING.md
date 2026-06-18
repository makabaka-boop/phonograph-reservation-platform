# 测试指南

## 测试框架选型

### 前端
- **测试框架**: Vitest
- **组件测试**: @vue/test-utils
- **DOM 环境**: jsdom
- **断言库**: @testing-library/jest-dom
- **用户交互**: @testing-library/user-event

### 后端
- **测试框架**: Jest
- **API 测试**: Supertest
- **Mock 策略**: Jest Mock Functions

## 目录结构

```
phonograph-reservation-platform/
├── frontend/
│   └── src/
│       ├── test/
│       │   └── setup.js          # 前端测试全局配置
│       ├── utils/
│       │   ├── request.js
│       │   └── request.test.js   # 请求工具测试
│       ├── router/
│       │   ├── index.js
│       │   └── index.test.js     # 路由守卫测试
│       └── views/
│           ├── Login.vue
│           └── Login.test.js     # 登录组件测试
├── backend/
│   ├── test/
│   │   └── setup.js              # 后端测试全局配置
│   ├── middleware/
│   │   ├── auth.js
│   │   └── auth.test.js          # 认证中间件测试
│   ├── routes/
│   │   ├── auth.js
│   │   ├── auth.test.js          # 认证接口测试
│   │   ├── admin.js
│   │   ├── admin.test.js         # 管理员接口测试
│   │   ├── guide.js
│   │   ├── guide.test.js         # 讲解员接口测试
│   │   ├── repair.js
│   │   ├── repair.test.js        # 维修员接口测试
│   │   ├── stats.js
│   │   └── stats.test.js         # 统计接口测试
│   ├── database.js
│   └── database.test.js          # 数据库模块测试
└── package.json                  # 根目录统一命令
```

## 运行命令

### 统一命令（推荐）

在项目根目录执行：

```bash
# 运行所有测试（后端 + 前端）
npm test

# 仅运行前端测试
npm run test:frontend

# 仅运行后端测试
npm run test:backend

# 前端监听模式
npm run test:watch:frontend

# 后端监听模式
npm run test:watch:backend

# 生成覆盖率报告
npm run test:coverage
```

### 前端单独命令

在 `frontend/` 目录执行：

```bash
# 运行所有测试
npm test

# 监听模式
npm run test:watch

# UI 界面模式
npm run test:ui

# 生成覆盖率报告
npm run test:coverage
```

### 后端单独命令

在 `backend/` 目录执行：

```bash
# 运行所有测试
npm test

# 监听模式
npm run test:watch

# 生成覆盖率报告
npm run test:coverage
```

## 测试覆盖范围

### 前端测试（30 个用例）

1. **request 工具模块**
   - 请求拦截器：token 添加、无 token 场景
   - 响应拦截器：正常数据返回
   - 错误处理：401、403、500、网络错误、空错误信息

2. **路由守卫模块**
   - 登录页访问
   - 受保护页面访问
   - 权限判断
   - 多角色权限
   - 空用户信息

3. **登录组件**
   - 组件渲染：容器、标题、表单初始状态、账号提示
   - 登录逻辑：成功存储 token/user、跳转首页、成功提示
   - Loading 状态
   - 失败处理
   - 表单验证失败

### 后端测试（126 个用例）

1. **认证中间件**（12 个用例）
   - authenticate：无 token、无效 token、有效 token、空 Authorization、格式错误
   - requireRole：未认证、角色不匹配、角色匹配、多角色匹配、无 role 属性

2. **认证路由**（11 个用例）
   - 登录：用户名不存在、密码错误、登录成功、token 验证
   - 数据库错误、空请求体
   - 初始化默认用户：用户已存在、创建三个默认用户、角色验证

3. **管理员路由**（20 个用例）
   - 机器管理：列表、创建、更新、删除、默认值
   - 时段管理：列表、单条创建、批量创建、删除
   - 系统规则：列表、更新（存在/不存在）
   - 用户管理：列表、不含密码字段

4. **讲解员路由**（23 个用例）
   - 预约管理：列表、创建（各种边界条件）、签到、完成、取消、未到场标记
   - 反馈管理：提交、列表
   - 机器状态：停用、恢复

5. **维修员路由**（16 个用例）
   - 维护记录：列表、筛选（机器ID、类型、日期范围）
   - 创建维护记录：停机维护、上油保养、复检、失败场景
   - 待维护机器列表
   - 试转失败统计

6. **统计路由**（17 个用例）
   - 预约趋势、机器利用率、反馈标签
   - 维护列表、频繁停用、试转失败、超期维护
   - 概览数据、机器列表、可用时段

7. **数据库模块**（27 个用例）
   - run 函数：Promise 返回、成功、失败、参数传递、默认参数
   - get 函数：Promise 返回、成功、无数据、失败
   - all 函数：Promise 返回、成功、无数据、失败
   - initDatabase：创建所有表、各表存在性验证、失败处理
   - migrateDatabase：列已存在、列不存在、查询失败

## Mock 策略

### 前端 Mock

1. **API 请求 Mock**
   - 使用 `vi.mock('axios')` 模拟 axios
   - 模拟请求拦截器和响应拦截器
   - 模拟各种 HTTP 错误状态码

2. **路由 Mock**
   - Mock vue-router 的 `createRouter` 和 `createWebHistory`
   - 模拟路由跳转行为

3. **UI 组件 Mock**
   - Mock Element Plus 组件
   - Mock ElMessage 提示组件

4. **浏览器 API Mock**
   - Mock localStorage
   - Mock ResizeObserver、IntersectionObserver
   - Mock matchMedia

### 后端 Mock

1. **数据库 Mock**
   - Mock sqlite3 模块的 Database 类
   - Mock db.run、db.get、db.all、db.serialize 方法
   - 模拟数据库成功和失败场景

2. **认证中间件 Mock**
   - Mock authenticate 中间件，直接注入用户信息
   - Mock requireRole 中间件，直接放行

3. **第三方依赖 Mock**
   - Mock bcryptjs 用于密码验证
   - Mock jsonwebtoken 用于 token 验证

## 测试规范

### 命名规范
- 测试文件：`*.test.js`，与被测文件同目录
- 测试套件：使用 `describe` 描述模块名称
- 测试用例：使用 `it` 描述具体行为，以"应"开头

### 隔离原则
- 每个测试用例独立，不依赖其他测试结果
- 使用 `beforeEach` 重置 mock 状态
- 数据库、API 等外部依赖全部 mock

### 断言原则
- 一个测试用例只验证一个核心行为
- 使用明确的断言，避免模糊匹配
- 覆盖正常、异常、边界三种场景
