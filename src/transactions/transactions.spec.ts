import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../app.module';
import { SqliteService } from '../database/sqlite.service';

// Use an in-memory SQLite database so the tests never touch boonese-gamestore.sqlite.
// The database is created and seeded fresh for every test (see beforeEach).
process.env.DB_PATH = ':memory:';

describe('Boonese Gaming - Transactions (Jest + Supertest)', () => {
  let app: INestApplication;
  let db: SqliteService;

  const REGULAR_USER_ID = 2; // seeded user "user1" with role USER
  const VALID_GAME_ID = 1; // seeded game "Grand Theft Auto VI" with 3 AVAILABLE keys
  const NOT_FOUND_GAME_ID = 9999; // id that does not exist in the games table

  const countTransactions = async (): Promise<number> => {
    const row = await db.get<{ count: number }>('SELECT COUNT(*) as count FROM transactions');
    return row!.count;
  };

  beforeEach(async () => {
    const moduleRef: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();

    db = moduleRef.get<SqliteService>(SqliteService);
  });

  afterEach(async () => {
    await app.close();
  });

  describe('A. Successful Purchase Workflow', () => {
    it('returns 201, the activation keyCode, and marks the key as SOLD in the database', async () => {
      // Arrange: the game has at least one AVAILABLE key
      const available = await db.get<{ count: number }>(
        'SELECT COUNT(*) as count FROM game_keys WHERE game_id = ? AND status = ?',
        [VALID_GAME_ID, 'AVAILABLE'],
      );
      expect(available!.count).toBeGreaterThan(0);

      // Act
      const res = await request(app.getHttpServer())
        .post('/transactions/purchase')
        .send({ userId: REGULAR_USER_ID, gameId: VALID_GAME_ID });

      // Assert 1: HTTP status 201
      expect(res.status).toBe(201);

      // Assert 2: the response body contains the activation key code
      expect(res.body).toHaveProperty('key');
      expect(res.body.key).toEqual(expect.any(String));
      expect(res.body.key.length).toBeGreaterThan(0);
      expect(res.body.transactionId).toEqual(expect.any(Number));

      // Assert 3: that key is now SOLD in the database
      const soldKey = await db.get<{ game_id: number; status: string }>(
        'SELECT game_id, status FROM game_keys WHERE key_code = ?',
        [res.body.key],
      );
      expect(soldKey).toBeDefined();
      expect(soldKey!.game_id).toBe(VALID_GAME_ID);
      expect(soldKey!.status).toBe('SOLD');

      // Assert 4: exactly one transaction row was recorded for this purchase
      expect(await countTransactions()).toBe(1);
    });
  });

  describe('B. Out of Stock Validation', () => {
    it('returns 400 and creates no new record in the transactions table', async () => {
      // Arrange: make the game run out of stock (no AVAILABLE keys left)
      await db.run('UPDATE game_keys SET status = ? WHERE game_id = ?', ['SOLD', VALID_GAME_ID]);
      const before = await countTransactions();

      // Act
      const res = await request(app.getHttpServer())
        .post('/transactions/purchase')
        .send({ userId: REGULAR_USER_ID, gameId: VALID_GAME_ID });

      // Assert 1: HTTP status 400 with the out-of-stock message
      expect(res.status).toBe(400);
      expect(res.body.message).toBe('No available game keys remaining for this game');

      // Assert 2: no new record in the transactions table
      expect(await countTransactions()).toBe(before);
    });
  });

  describe('C. Not Found Game', () => {
    it('returns 404 when requesting a game that does not exist', async () => {
      // Arrange: make sure the id really does not exist
      const game = await db.get('SELECT id FROM games WHERE id = ?', [NOT_FOUND_GAME_ID]);
      expect(game).toBeUndefined();

      // Act
      const res = await request(app.getHttpServer()).get(`/games/${NOT_FOUND_GAME_ID}`);

      // Assert
      expect(res.status).toBe(404);
      expect(res.body.message).toBe(`Game with ID ${NOT_FOUND_GAME_ID} not found`);
    });

    it('returns 404 when purchasing a game that does not exist, and creates no transaction', async () => {
      const res = await request(app.getHttpServer())
        .post('/transactions/purchase')
        .send({ userId: REGULAR_USER_ID, gameId: NOT_FOUND_GAME_ID });

      expect(res.status).toBe(404);
      expect(res.body.message).toBe(`Game with ID ${NOT_FOUND_GAME_ID} not found`);
      expect(await countTransactions()).toBe(0);
    });
  });
});
