process.env.JWT_SECRET = 'test_secret_key_for_testing'
process.env.PORT = '0'

const mockDb = {
  run: jest.fn(),
  get: jest.fn(),
  all: jest.fn(),
  serialize: jest.fn((callback) => callback()),
  close: jest.fn()
}

jest.mock('sqlite3', () => ({
  verbose: () => ({
    Database: jest.fn(() => mockDb)
  })
}))

module.exports = { mockDb }
