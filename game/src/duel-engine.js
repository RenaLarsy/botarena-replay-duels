// BotArena duel engine: sealed-bid delivery orders, deterministic from a seed.
// Rules: 30 orders, size 1-5, ceiling 8-28, capacity 24, cost 3/unit.
// A bid is valid only above cost, at or under the ceiling, with capacity left.
// Lowest valid bid wins; equal bids go to Seat A (fixed priority, shown in UI).
// Every order sequence is played twice with seats swapped; totals decide.

export const ORDERS_PER_DUEL = 30;
export const START_CAPACITY = 24;
export const COST_PER_UNIT = 3;

export function seedToInt(seed) {
  let h = 2166136261;
  const s = String(seed);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function makeRng(seed) {
  let a = seedToInt(seed) || 1;
  return function next() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function ordersForSeed(seed) {
  const rng = makeRng('orders:' + seed);
  const orders = [];
  for (let i = 0; i < ORDERS_PER_DUEL; i++) {
    const size = 1 + Math.floor(rng() * 5);
    const ceiling = 8 + Math.floor(rng() * 21);
    orders.push({ index: i + 1, size, ceiling, cost: size * COST_PER_UNIT });
  }
  return orders;
}

export function validBid(bid, order, capacityLeft) {
  return Number.isInteger(bid) && bid > order.cost && bid <= order.ceiling
    && capacityLeft >= order.size;
}

function bidReason(bid, order, capacityLeft) {
  if (bid === null || bid === undefined) {
    return capacityLeft < order.size
      ? 'passed with only ' + capacityLeft + ' capacity left'
      : order.ceiling <= order.cost ? 'could not bid above cost ' + order.cost + ' under ceiling ' + order.ceiling
      : 'passed';
  }
  if (!Number.isInteger(bid)) return 'not an integer bid';
  if (capacityLeft < order.size) return 'not enough capacity left';
  if (bid <= order.cost) return 'bid not above cost ' + order.cost;
  if (bid > order.ceiling) return 'bid above ceiling ' + order.ceiling;
  return 'valid';
}

// One playing: seatA/seatB are bot objects {id,name,bid(state)}.
export function playSequence(orders, seatA, seatB, seed, playing) {
  const cap = { A: START_CAPACITY, B: START_CAPACITY };
  const score = { A: 0, B: 0 };
  const won = { A: 0, B: 0 };
  const rows = [];
  for (const order of orders) {
    const stateFor = (seat, bot, foe) => ({
      seed, playing, orderIndex: order.index, ordersLeft: ORDERS_PER_DUEL - order.index + 1,
      size: order.size, ceiling: order.ceiling, cost: order.cost,
      capacityLeft: cap[seat], score: score[seat], foeScore: score[seat === 'A' ? 'B' : 'A'],
      seat, botId: bot.id, foeId: foe.id,
      rng: makeRng(seed + ':' + playing + ':' + order.index + ':' + bot.id),
    });
    const bidA = seatA.bid(stateFor('A', seatA, seatB));
    const bidB = seatB.bid(stateFor('B', seatB, seatA));
    const okA = validBid(bidA, order, cap.A);
    const okB = validBid(bidB, order, cap.B);
    let winner = null;
    let why;
    if (okA && okB && bidA === bidB) {
      winner = 'A';
      why = 'Tie at ' + bidA + ' — fixed Seat A priority decides.';
    } else if (okA && (!okB || bidA < bidB)) {
      winner = 'A';
      why = okB ? 'Lower valid bid wins (' + bidA + ' < ' + bidB + ').'
        : 'Only valid bid — ' + seatB.name + ' ' + bidReason(bidB, order, cap.B) + '.';
    } else if (okB) {
      winner = 'B';
      why = okA ? 'Lower valid bid wins (' + bidB + ' < ' + bidA + ').'
        : 'Only valid bid — ' + seatA.name + ' ' + bidReason(bidA, order, cap.A) + '.';
    } else {
      why = 'No valid bid (' + seatA.name + ' ' + bidReason(bidA, order, cap.A)
        + '; ' + seatB.name + ' ' + bidReason(bidB, order, cap.B) + ') — order goes to nobody.';
    }
    let profit = 0;
    if (winner) {
      const bid = winner === 'A' ? bidA : bidB;
      profit = bid - order.cost;
      cap[winner] -= order.size;
      score[winner] += profit;
      won[winner] += 1;
    }
    rows.push({
      playing, order: order.index, size: order.size, ceiling: order.ceiling, cost: order.cost,
      bidA: bidA ?? null, bidB: bidB ?? null, validA: okA, validB: okB,
      winner, profit, why,
      capA: cap.A, capB: cap.B, scoreA: score.A, scoreB: score.B,
    });
  }
  return { rows, score, cap, won };
}

// Full duel: same orders twice, seats swapped, capacity reset each playing.
export function runDuel(botX, botY, seed) {
  const orders = ordersForSeed(seed);
  const first = playSequence(orders, botX, botY, seed, 1);
  const second = playSequence(orders, botY, botX, seed, 2);
  const totalX = first.score.A + second.score.B;
  const totalY = first.score.B + second.score.A;
  const log = {
    format: 'botarena-duel/1', seed: String(seed),
    botX: botX.id, botY: botY.id, tiePriority: 'Seat A',
    orders, playings: [
      { playing: 1, seatA: botX.id, seatB: botY.id, rows: first.rows },
      { playing: 2, seatA: botY.id, seatB: botX.id, rows: second.rows },
    ],
    totalX, totalY,
    winner: totalX > totalY ? botX.id : totalY > totalX ? botY.id : 'draw',
  };
  log.hash = duelLogHash(log);
  return log;
}

export function duelLogHash(log) {
  const { hash, ...rest } = log;
  const text = JSON.stringify(rest);
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return ((h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0')).slice(0, 12);
}
