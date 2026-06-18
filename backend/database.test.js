jest.mock('sqlite3', () => {
  const mockDb = {
    run: jest.fn(),
    get: jest.fn(),
    all: jest.fn(),
    serialize: jest.fn((callback) => callback()),
    close: jest.fn()
  }
  return {
    verbose: () => ({
      Database: jest.fn(() => mockDb)
    })
  }
})

const sqlite3 = require('sqlite3')
const { run, get, all, initDatabase, migrateDatabase } = require('./database')

describe('数据库模块', () => {
  let mockDb

  const getCallback = (args) => args[args.length - 1]

  beforeEach(() => {
    jest.clearAllMocks()
    mockDb = new (sqlite3.verbose().Database)()
    mockDb.run.mockImplementation(() => {})
    mockDb.get.mockImplementation(() => {})
    mockDb.all.mockImplementation(() => {})
  })

  describe('run 函数', () => {
    it('应返回 Promise', () => {
      mockDb.run.mockImplementation(function (sql, params, callback) {
        callback(null)
      })

      const result = run('SELECT 1')
      expect(result).toBeInstanceOf(Promise)
    })

    it('执行成功时应 resolve 结果', async () => {
      mockDb.run.mockImplementation(function (sql, params, callback) {
        this.lastID = 1
        this.changes = 1
        callback.call(this, null)
      })

      const result = await run('INSERT INTO test VALUES (?)', ['value'])
      expect(result.id).toBe(1)
      expect(result.changes).toBe(1)
    })

    it('执行失败时应 reject 错误', async () => {
      const testError = new Error('Test error')
      mockDb.run.mockImplementation(function (sql, params, callback) {
        callback(testError)
      })

      await expect(run('INVALID SQL')).rejects.toThrow('Test error')
    })

    it('应正确传递 SQL 和参数', async () => {
      mockDb.run.mockImplementation(function (sql, params, callback) {
        callback(null)
      })

      await run('SELECT * FROM test WHERE id = ?', [1])
      expect(mockDb.run).toHaveBeenCalledWith(
        'SELECT * FROM test WHERE id = ?',
        [1],
        expect.any(Function)
      )
    })

    it('params 未提供时应使用空数组', async () => {
      mockDb.run.mockImplementation(function (sql, params, callback) {
        callback(null)
      })

      await run('SELECT 1')
      expect(mockDb.run).toHaveBeenCalledWith(
        'SELECT 1',
        [],
        expect.any(Function)
      )
    })
  })

  describe('get 函数', () => {
    it('应返回 Promise', () => {
      mockDb.get.mockImplementation((sql, params, callback) => {
        callback(null, {})
      })

      const result = get('SELECT 1')
      expect(result).toBeInstanceOf(Promise)
    })

    it('执行成功时应 resolve 单行数据', async () => {
      const mockRow = { id: 1, name: 'test' }
      mockDb.get.mockImplementation((sql, params, callback) => {
        callback(null, mockRow)
      })

      const result = await get('SELECT * FROM test WHERE id = ?', [1])
      expect(result).toEqual(mockRow)
    })

    it('无数据时应 resolve undefined', async () => {
      mockDb.get.mockImplementation((sql, params, callback) => {
        callback(null, undefined)
      })

      const result = await get('SELECT * FROM test WHERE id = ?', [999])
      expect(result).toBeUndefined()
    })

    it('执行失败时应 reject 错误', async () => {
      const testError = new Error('Test error')
      mockDb.get.mockImplementation((sql, params, callback) => {
        callback(testError)
      })

      await expect(get('INVALID SQL')).rejects.toThrow('Test error')
    })
  })

  describe('all 函数', () => {
    it('应返回 Promise', () => {
      mockDb.all.mockImplementation((sql, params, callback) => {
        callback(null, [])
      })

      const result = all('SELECT 1')
      expect(result).toBeInstanceOf(Promise)
    })

    it('执行成功时应 resolve 多行数据', async () => {
      const mockRows = [
        { id: 1, name: 'test1' },
        { id: 2, name: 'test2' }
      ]
      mockDb.all.mockImplementation((sql, params, callback) => {
        callback(null, mockRows)
      })

      const result = await all('SELECT * FROM test')
      expect(result).toEqual(mockRows)
      expect(result.length).toBe(2)
    })

    it('无数据时应 resolve 空数组', async () => {
      mockDb.all.mockImplementation((sql, params, callback) => {
        callback(null, [])
      })

      const result = await all('SELECT * FROM test WHERE 1=0')
      expect(result).toEqual([])
    })

    it('执行失败时应 reject 错误', async () => {
      const testError = new Error('Test error')
      mockDb.all.mockImplementation((sql, params, callback) => {
        callback(testError)
      })

      await expect(all('INVALID SQL')).rejects.toThrow('Test error')
    })
  })

  describe('initDatabase 函数', () => {
    beforeEach(() => {
      mockDb.run.mockImplementation((sql, ...args) => {
        const callback = getCallback(args)
        if (typeof callback === 'function') {
          callback(null)
        }
      })
    })

    it('应返回 Promise', () => {
      const result = initDatabase()
      expect(result).toBeInstanceOf(Promise)
    })

    it('应创建所有必要的表', async () => {
      await initDatabase()

      const createTableCalls = mockDb.run.mock.calls.filter(
        call => typeof call[0] === 'string' && call[0].toUpperCase().includes('CREATE TABLE')
      )

      expect(createTableCalls.length).toBeGreaterThanOrEqual(7)
    })

    it('应创建 users 表', async () => {
      await initDatabase()

      const hasUsersTable = mockDb.run.mock.calls.some(
        call => typeof call[0] === 'string' && call[0].includes('CREATE TABLE IF NOT EXISTS users')
      )
      expect(hasUsersTable).toBe(true)
    })

    it('应创建 machines 表', async () => {
      await initDatabase()

      const hasMachinesTable = mockDb.run.mock.calls.some(
        call => typeof call[0] === 'string' && call[0].includes('CREATE TABLE IF NOT EXISTS machines')
      )
      expect(hasMachinesTable).toBe(true)
    })

    it('应创建 appointments 表', async () => {
      await initDatabase()

      const hasAppointmentsTable = mockDb.run.mock.calls.some(
        call => typeof call[0] === 'string' && call[0].includes('CREATE TABLE IF NOT EXISTS appointments')
      )
      expect(hasAppointmentsTable).toBe(true)
    })

    it('应创建 time_slots 表', async () => {
      await initDatabase()

      const hasTimeSlotsTable = mockDb.run.mock.calls.some(
        call => typeof call[0] === 'string' && call[0].includes('CREATE TABLE IF NOT EXISTS time_slots')
      )
      expect(hasTimeSlotsTable).toBe(true)
    })

    it('应创建 maintenance_records 表', async () => {
      await initDatabase()

      const hasTable = mockDb.run.mock.calls.some(
        call => typeof call[0] === 'string' && call[0].includes('CREATE TABLE IF NOT EXISTS maintenance_records')
      )
      expect(hasTable).toBe(true)
    })

    it('应创建 feedback 表', async () => {
      await initDatabase()

      const hasTable = mockDb.run.mock.calls.some(
        call => typeof call[0] === 'string' && call[0].includes('CREATE TABLE IF NOT EXISTS feedback')
      )
      expect(hasTable).toBe(true)
    })

    it('应创建 system_rules 表', async () => {
      await initDatabase()

      const hasTable = mockDb.run.mock.calls.some(
        call => typeof call[0] === 'string' && call[0].includes('CREATE TABLE IF NOT EXISTS system_rules')
      )
      expect(hasTable).toBe(true)
    })

    it('创建失败时应 reject 错误', async () => {
      const testError = new Error('Create table error')
      mockDb.run.mockImplementation((sql, ...args) => {
        const callback = args[args.length - 1]
        if (typeof callback === 'function') {
          callback(testError)
        }
      })

      let caughtError = null
      try {
        await initDatabase()
      } catch (e) {
        caughtError = e
      }
      expect(caughtError).toBeDefined()
      expect(caughtError.message).toBe('Create table error')
    })
  })

  describe('migrateDatabase 函数', () => {
    it('应返回 Promise', () => {
      mockDb.all.mockImplementation((sql, callback) => {
        callback(null, [])
      })

      const result = migrateDatabase()
      expect(result).toBeInstanceOf(Promise)
    })

    it('列已存在时不应执行迁移', async () => {
      mockDb.all.mockImplementation((sql, callback) => {
        callback(null, [
          { name: 'id' },
          { name: 'cancel_reason' },
          { name: 'cancelled_at' },
          { name: 'no_show_at' }
        ])
      })

      await migrateDatabase()

      const alterCalls = mockDb.run.mock.calls.filter(
        call => typeof call[0] === 'string' && call[0].toUpperCase().includes('ALTER TABLE')
      )
      expect(alterCalls.length).toBe(0)
    })

    it('列不存在时应执行迁移', async () => {
      mockDb.all.mockImplementation((sql, callback) => {
        callback(null, [{ name: 'id' }])
      })
      mockDb.run.mockImplementation((sql, callback) => {
        if (typeof callback === 'function') {
          callback(null)
        }
      })

      await migrateDatabase()

      const alterCalls = mockDb.run.mock.calls.filter(
        call => typeof call[0] === 'string' && call[0].toUpperCase().includes('ALTER TABLE')
      )
      expect(alterCalls.length).toBeGreaterThan(0)
    })

    it('PRAGMA 查询失败时应 reject 错误', async () => {
      const testError = new Error('PRAGMA error')
      mockDb.all.mockImplementation((sql, callback) => {
        callback(testError)
      })

      await expect(migrateDatabase()).rejects.toThrow('PRAGMA error')
    })
  })
})
