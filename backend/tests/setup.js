const { initTestDatabase, closeTestDatabase } = require('./helpers/test-db');

beforeAll(async () => {
  await initTestDatabase();
});

afterAll(async () => {
  await closeTestDatabase();
});
