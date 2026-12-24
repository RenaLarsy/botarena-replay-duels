// BotArena duel engine: deterministic sealed-bid delivery duels.
// Rules: 30 orders (size 1-5, ceiling 8-28, cost 3/unit), 24 capacity per
// playing, lowest valid bid wins, tie goes to Seat A, no valid bid = nobody.
// The same 30 orders are played twice with seats swapped; totals decide.

export const ORDERS_PER_SEQUENCE = 30;
export const CAPACITY_PER_PLAYING = 24;
export const COST_PER_UNIT = 3;

// Small seeded PRNG (mulberry32) so a seed always yields the same sequence.
export function seededRng(seed) {
  let a = (Number(seed) >>> 0) || 1;
  return function nextRandom() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The 30 delivery orders for a seed: size 1-5 units, ceiling 8-28 points.
export function ordersForSeed(seed) {
  const rng = seededRng(seed);
  const orders = [];
  for (let i = 0; i < ORDERS_PER_SEQUENCE; i += 1) {
    const size = 1 + Math.floor(rng() * 5);
    const ceiling = 8 + Math.floor(rng() * 21);
    orders.push({ index: i, size, ceiling, cost: size * COST_PER_UNIT });
  }
  return orders;
}

// A bid is valid only if: integer, above cost, at most the ceiling, and the
// bot still has at least `size` capacity left. Anything else is a pass.
export function validBid(bid, order, capacityLeft) {
  return Number.isInteger(bid)
    && bid > order.cost
    && bid <= order.ceiling
    && capacityLeft >= order.size;
}

// Why a bid was rejected, for honest on-screen explanations.
export function bidRejectionReason(bid, order, capacityLeft) {
  if (bid === null || bid === undefined) return 'pass';
  if (!Number.isInteger(bid)) return 'not an integer';
  if (capacityLeft < order.size) return 'not enough capacity';
  if (bid <= order.cost) return 'not above cost';
  if (bid > order.ceiling) return 'above ceiling';
  return '';
}

// FNV-1a hash of the canonical duel log: same seed + bots = same hash.
export function duelLogHash(log) {
  const canonical = JSON.stringify([
    log.seed, log.botA, log.botB,
    log.playings.map((p) => p.rows.map((r) => [
      r.size, r.ceiling, r.bidA, r.bidB, r.winner, r.profit, r.capA, r.capB,
    ])),
    log.totals,
  ]);
  let h = 0x811c9dc5;
  for (let i = 0; i < canonical.length; i += 1) {
    h ^= canonical.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0').toUpperCase();
}

// One playing of the 30 orders. seatA/seatB are bot objects; capacity and
// score both start fresh (24 capacity) for every playing.
export function runPlaying(orders, seatA, seatB, seed, playing) {
  let capA = CAPACITY_PER_PLAYING;
  let capB = CAPACITY_PER_PLAYING;
  let scoreA = 0;
  let scoreB = 0;
  const rows = [];
  for (const order of orders) {
    const base = {
      size: order.size, ceiling: order.ceiling, cost: order.cost,
      orderIndex: order.index, ordersLeft: ORDERS_PER_SEQUENCE - order.index,
      seed, playing,
    };
    // Sealed bids: both bots decide from the same pre-reveal state.
    const rawA = seatA.bid({
      ...base, seat: 'A', capacityLeft: capA, foeCapacityLeft: capB,
      score: scoreA, foeScore: scoreB,
      rng: seededRng(seed * 7919 + playing * 104729 + order.index * 31 + 7),
    });
    const rawB = seatB.bid({
      ...base, seat: 'B', capacityLeft: capB, foeCapacityLeft: capA,
      score: scoreB, foeScore: scoreA,
      rng: seededRng(seed * 7919 + playing * 104729 + order.index * 31 + 13),
    });
    const okA = validBid(rawA, order, capA);
    const okB = validBid(rawB, order, capB);
    const bidA = okA ? rawA : null;
    const bidB = okB ? rawB : null;
    let winner = null; // null = order goes to nobody
    if (okA && okB) winner = bidA <= bidB ? 'A' : 'B'; // tie -> Seat A
    else if (okA) winner = 'A';
    else if (okB) winner = 'B';
    let profit = 0;
    if (winner === 'A') { profit = bidA - order.cost; scoreA += profit; capA -= order.size; }
    if (winner === 'B') { profit = bidB - order.cost; scoreB += profit; capB -= order.size; }
    rows.push({
      index: order.index, size: order.size, ceiling: order.ceiling, cost: order.cost,
      rawA: rawA ?? null, rawB: rawB ?? null, bidA, bidB, winner, profit,
      capA, capB, scoreA, scoreB,
      tie: okA && okB && bidA === bidB,
      reasonA: okA ? '' : bidRejectionReason(rawA, order, capA + (winner === 'A' ? order.size : 0)),
      reasonB: okB ? '' : bidRejectionReason(rawB, order, capB + (winner === 'B' ? order.size : 0)),
    });
  }
  return { playing, seatA: seatA.id, seatB: seatB.id, rows, scoreA, scoreB, capA, capB };
}

// Full duel: same 30 orders twice, seats swapped in playing 2, totals decide.
export function runDuel(seed, botA, botB) {
  const orders = ordersForSeed(seed);
  const first = runPlaying(orders, botA, botB, seed, 1);
  const second = runPlaying(orders, botB, botA, seed, 2);
  const totalA = first.scoreA + second.scoreB;
  const totalB = first.scoreB + second.scoreA;
  const log = {
    seed, botA: botA.id, botB: botB.id, orders,
    playings: [first, second],
    totals: { [botA.id]: totalA, [botB.id]: totalB },
    winner: totalA === totalB ? null : (totalA > totalB ? botA.id : botB.id),
  };
  log.hash = duelLogHash(log);
  return log;
}
