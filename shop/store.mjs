// Where the seats are counted: in memory, or in PostgreSQL if there is an address for it.

const SHOW = 'The Night Herons';

export async function openStore(url) {
  if (!url) {
    let seats = 120;
    return {
      left: async () => seats,
      sell: async () => seats > 0 && seats-- > 0,
      close: async () => {},
    };
  }
  const { default: pg } = await import('pg');
  const db = new pg.Pool({
    connectionString: url,
    max: 10, // connections per copy of the shop
    connectionTimeoutMillis: 1000, // do not wait for ever
    query_timeout: 1000,
  });
  db.on('error', () => {}); // a lost connection is replaced; the next query will say if that fails
  return {
    left: async () => (await db.query('select seats from shows where name = $1', [SHOW])).rows[0].seats,
    sell: async () => {
      const r = await db.query('update shows set seats = seats - 1 where name = $1 and seats > 0', [SHOW]);
      return r.rowCount === 1;
    },
    close: () => db.end(),
  };
}
