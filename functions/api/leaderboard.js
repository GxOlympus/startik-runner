const CUP_ID = 'STARTIK-CUP-18';
const MAX_ATTEMPTS = 3;
const PLAYER_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function reply(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }
  });
}

function cleanName(value) {
  if (typeof value !== 'string') return null;
  const name = value.trim().replace(/\s+/g, ' ');
  return name.length >= 1 && name.length <= 14 && !/[\u0000-\u001f\u007f]/.test(name) ? name : null;
}

async function snapshot(db, playerId) {
  const { results = [] } = await db.prepare(`
    SELECT player_id, name, coins, distance, attempts FROM (
      SELECT r.player_id, p.name, r.coins, r.distance,
        (SELECT COUNT(*) FROM runs a WHERE a.player_id = r.player_id AND a.cup_id = ?) AS attempts,
        ROW_NUMBER() OVER (PARTITION BY r.player_id ORDER BY r.coins DESC, r.distance DESC, r.started_at ASC) AS place
      FROM runs r JOIN players p ON p.id = r.player_id
      WHERE r.cup_id = ? AND r.status = 'complete'
    ) WHERE place = 1 ORDER BY coins DESC, distance DESC, name COLLATE NOCASE LIMIT 100
  `).bind(CUP_ID, CUP_ID).all();
  const entries = results.map((row, index) => ({
    id: `place-${index + 1}`, name: row.name, coins: row.coins, distance: row.distance,
    attempts: row.attempts, isYou: row.player_id === playerId
  }));
  let me = { attempts: 0, remaining: MAX_ATTEMPTS, best: null };
  if (playerId) {
    const count = await db.prepare('SELECT COUNT(*) AS used FROM runs WHERE cup_id = ? AND player_id = ?')
      .bind(CUP_ID, playerId).first();
    const best = await db.prepare(`SELECT coins, distance FROM runs WHERE cup_id = ? AND player_id = ?
      AND status = 'complete' ORDER BY coins DESC, distance DESC LIMIT 1`).bind(CUP_ID, playerId).first();
    me = { attempts: count?.used || 0, remaining: Math.max(0, MAX_ATTEMPTS - (count?.used || 0)), best: best || null };
  }
  return { cup: CUP_ID, entries, me };
}

export async function onRequestGet({ request, env }) {
  if (!env.DB) return reply({ error: 'Leaderboard is not configured' }, 503);
  const playerId = new URL(request.url).searchParams.get('playerId');
  if (playerId && !PLAYER_ID.test(playerId)) return reply({ error: 'Invalid player' }, 400);
  try { return reply(await snapshot(env.DB, playerId)); }
  catch { return reply({ error: 'Leaderboard unavailable' }, 503); }
}

export async function onRequestPost({ request, env }) {
  if (!env.DB) return reply({ error: 'Leaderboard is not configured' }, 503);
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) return reply({ error: 'JSON required' }, 415);
  if (Number(request.headers.get('content-length') || 0) > 2048) return reply({ error: 'Request too large' }, 413);
  let data;
  try { data = await request.json(); } catch { return reply({ error: 'Invalid JSON' }, 400); }
  if (!data || !PLAYER_ID.test(data.playerId || '')) return reply({ error: 'Invalid player' }, 400);
  const db = env.DB;
  const now = Date.now();
  try {
    if (data.action === 'start') {
      const name = cleanName(data.name);
      if (!name) return reply({ error: 'Invalid name' }, 400);
      const id = crypto.randomUUID();
      await db.prepare(`INSERT INTO players(id, name) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET name = excluded.name`)
        .bind(data.playerId, name).run();
      const inserted = await db.prepare(`INSERT INTO runs(id, cup_id, player_id, started_at, status)
        SELECT ?, ?, ?, ?, 'pending' WHERE (SELECT COUNT(*) FROM runs WHERE cup_id = ? AND player_id = ?) < ?`)
        .bind(id, CUP_ID, data.playerId, now, CUP_ID, data.playerId, MAX_ATTEMPTS).run();
      if (!inserted.meta.changes) return reply({ error: 'No attempts left', ...await snapshot(db, data.playerId) }, 409);
      const board = await snapshot(db, data.playerId);
      return reply({ ...board, runId: id, index: board.me.attempts - 1 });
    }
    if (data.action === 'finish') {
      if (!PLAYER_ID.test(data.runId || '') || !Number.isSafeInteger(data.coins) || !Number.isSafeInteger(data.distance) ||
        data.coins < 0 || data.distance < 0 || data.coins > 200000 || data.distance > 1000000) {
        return reply({ error: 'Invalid run' }, 400);
      }
      const run = await db.prepare('SELECT started_at, status, coins, distance FROM runs WHERE id = ? AND cup_id = ? AND player_id = ?')
        .bind(data.runId, CUP_ID, data.playerId).first();
      if (!run) return reply({ error: 'Run not found' }, 404);
      if (run.status === 'complete') {
        return run.coins === data.coins && run.distance === data.distance
          ? reply(await snapshot(db, data.playerId)) : reply({ error: 'Run already submitted' }, 409);
      }
      const seconds = Math.max(0, (now - run.started_at) / 1000);
      if (data.distance > 80 * (seconds + 2) || data.coins > data.distance * 2 + 30)
        return reply({ error: 'Run exceeds course limits' }, 422);
      const updated = await db.prepare(`UPDATE runs SET coins = ?, distance = ?, ended_at = ?, status = 'complete'
        WHERE id = ? AND cup_id = ? AND player_id = ? AND status = 'pending'`)
        .bind(data.coins, data.distance, now, data.runId, CUP_ID, data.playerId).run();
      if (!updated.meta.changes) return reply({ error: 'Run already submitted' }, 409);
      return reply(await snapshot(db, data.playerId));
    }
    return reply({ error: 'Unknown action' }, 400);
  } catch { return reply({ error: 'Leaderboard unavailable' }, 503); }
}
