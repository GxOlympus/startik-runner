export function cleanName(value) {
  return String(value || '').trim().replace(/\s+/g, ' ').slice(0, 14) || 'PLAYER';
}

export const pointsForCoins = coins => Math.max(0, Math.floor(Number(coins) || 0)) * 10;

export function rankScores(entries, limit = 10) {
  return entries
    .filter(entry => entry && Number.isFinite(entry.coins) && Number.isFinite(entry.distance))
    .map(entry => ({
      id: String(entry.id),
      name: cleanName(entry.name),
      coins: Math.max(0, Math.floor(entry.coins)),
      distance: Math.max(0, Math.floor(entry.distance))
    }))
    .sort((a, b) => b.coins - a.coins || b.distance - a.distance || a.id.localeCompare(b.id))
    .slice(0, limit);
}
