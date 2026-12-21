import { DatabaseSync } from 'node:sqlite';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { routes, parseEvent } from './routes.mjs';

const digest = value => createHash('sha256').update(value).digest('hex');
const day = 86400000;

// One writer and one sequential worker per product in a single process.
export class Inbox {
  constructor(path, key) {
    if (!Buffer.isBuffer(key) || key.length !== 32) throw Error('Invalid encryption key');
    this.key = key;
    this.db = new DatabaseSync(path);
    this.db.exec(`
      PRAGMA journal_mode=WAL;
      PRAGMA synchronous=FULL;
      PRAGMA busy_timeout=5000;
      PRAGMA secure_delete=ON;
      CREATE TABLE IF NOT EXISTS settings(fingerprint TEXT PRIMARY KEY);
      CREATE TABLE IF NOT EXISTS owners(resource TEXT PRIMARY KEY, product TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS inbox(
        seq INTEGER PRIMARY KEY, id TEXT UNIQUE NOT NULL, type TEXT NOT NULL,
        product TEXT, status TEXT NOT NULL, body BLOB, received INTEGER NOT NULL,
        attempts INTEGER DEFAULT 0, due INTEGER DEFAULT 0, code INTEGER);
      CREATE INDEX IF NOT EXISTS queue ON inbox(product,status,seq);
      CREATE TABLE IF NOT EXISTS links(
        resource TEXT, seq INTEGER REFERENCES inbox(seq) ON DELETE CASCADE,
        PRIMARY KEY(resource,seq));
      CREATE INDEX IF NOT EXISTS by_seq ON links(seq);`);
    const saved = this.db.prepare('SELECT fingerprint FROM settings').get();
    if (saved && saved.fingerprint !== digest(key)) {
      this.db.close();
      throw Error('Wrong encryption key for existing queue');
    }
    if (!saved) this.db.prepare('INSERT INTO settings VALUES(?)').run(digest(key));
  }

  seal(id, body) {
    const nonce = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.key, nonce);
    cipher.setAAD(Buffer.from(id));
    return Buffer.concat([nonce, cipher.update(body), cipher.final(), cipher.getAuthTag()]);
  }

  open(row) {
    const b = Buffer.from(row.body);
    const cipher = createDecipheriv('aes-256-gcm', this.key, b.subarray(0, 12));
    cipher.setAAD(Buffer.from(row.id));
    cipher.setAuthTag(b.subarray(-16));
    return Buffer.concat([cipher.update(b.subarray(12, -16)), cipher.final()]);
  }

  transaction(fn) {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const result = fn();
      this.db.exec('COMMIT');
      return result;
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  receive(raw, now = Date.now()) {
    let parsed;
    try { parsed = parseEvent(JSON.parse(raw)); } catch { return 'invalid'; }
    if (!parsed) return 'invalid';
    return this.transaction(() => {
      const id = digest(parsed.id);
      const inserted = this.db.prepare(`INSERT INTO inbox(id,type,body,received,status)
        VALUES(?,?,?,?,'unknown') ON CONFLICT(id) DO NOTHING`)
        .run(id, parsed.type, this.seal(id, raw), now);
      if (!inserted.changes) return 'duplicate';
      const seq = inserted.lastInsertRowid;
      for (const key of parsed.keys)
        this.db.prepare('INSERT INTO links VALUES(?,?)').run(digest(key), seq);
      this.resolve([seq]);
      return this.db.prepare('SELECT status FROM inbox WHERE seq=?').get(seq).status;
    });
  }

  // A late checkout can identify an earlier payment, then the subscription
  // identifies later renewals. A conflicting mapping is never overwritten.
  resolve(pending) {
    const lookup = this.db.prepare('SELECT product FROM owners WHERE resource=?');
    const waiting = this.db.prepare(`SELECT seq FROM links JOIN inbox USING(seq)
      WHERE resource=? AND status='unknown'`);
    for (const seq of pending) {
      const row = this.db.prepare("SELECT * FROM inbox WHERE seq=? AND status='unknown'").get(seq);
      if (!row) continue;
      const event = parseEvent(JSON.parse(this.open(row)));
      const keys = event.keys.map(digest);
      const owners = new Set([event.owner, ...keys.map(k => lookup.get(k)?.product)].filter(Boolean));
      const [product] = owners;
      if (event.conflict || owners.size > 1 || (event.bare && product && product !== 'retrato')) {
        this.db.prepare("UPDATE inbox SET status='conflict' WHERE seq=?").run(seq);
        continue;
      }
      if (!product) continue;
      const forward = routes[product].events.includes(event.type);
      this.db.prepare(`UPDATE inbox SET product=?, status=?, body=CASE WHEN ? THEN body END
        WHERE seq=?`).run(product, forward ? 'ready' : 'filtered', Number(forward), seq);
      for (const key of keys) {
        if (this.db.prepare('INSERT OR IGNORE INTO owners VALUES(?,?)').run(key, product).changes)
          for (const r of waiting.all(key)) pending.push(r.seq);
      }
    }
  }

  next(product, now) {
    const row = this.db.prepare(`SELECT * FROM inbox WHERE product=? AND status='ready'
      ORDER BY seq LIMIT 1`).get(product);
    return row && row.due <= now ? row : null;
  }

  bind(identifier, product) {
    if (!Object.hasOwn(routes,product)) throw Error('Unknown product');
    const resource = digest(identifier);
    return this.transaction(() => {
      const previous = this.db.prepare('SELECT product FROM owners WHERE resource=?').get(resource);
      if (previous && previous.product !== product) throw Error('Conflicting ownership');
      this.db.prepare('INSERT OR IGNORE INTO owners VALUES(?,?)').run(resource,product);
      const rows = this.db.prepare(`SELECT seq FROM links JOIN inbox USING(seq)
        WHERE resource=? AND status='unknown'`).all(resource);
      this.resolve(rows.map(r=>r.seq));
      return rows.length;
    });
  }

  finish(row, code, now) {
    if (code >= 200 && code < 300) {
      this.db.prepare("UPDATE inbox SET status='sent', body=NULL, code=? WHERE seq=?")
        .run(code, row.seq);
      return 'sent';
    }
    const due = now + Math.min(3600000, 5000 * 2 ** Math.min(row.attempts, 10));
    const status = row.attempts >= 29 ? 'failed' : 'ready';
    this.db.prepare('UPDATE inbox SET status=?, attempts=attempts+1, due=?, code=? WHERE seq=?')
      .run(status, due, code, row.seq);
    return status;
  }

  stats() {
    return this.db.prepare(`SELECT product,status,count(*) AS total,max(attempts) AS retries
      FROM inbox GROUP BY product,status`).all();
  }

  clean(now = Date.now()) {
    // Limit storage of unclassified and failed payloads. Keep deduplication longer.
    this.db.prepare(`UPDATE inbox SET body=NULL,status='expired'
      WHERE body IS NOT NULL AND status!='ready' AND received<?`).run(now - 30 * day);
    this.db.prepare('DELETE FROM inbox WHERE body IS NULL AND received<?').run(now - 90 * day);
    this.db.exec('PRAGMA wal_checkpoint(PASSIVE)');
  }
}
