// Bot interface: a bot is { id, name, blurb, bid(state) }.
// state = { seed, playing, orderIndex, ordersLeft, size, ceiling, cost,
//           capacityLeft, score, foeScore, seat, botId, foeId, rng }
// bid(state) returns one hidden integer bid, or null to pass.
// Valid only if bid > cost (3/unit), bid <= ceiling, capacityLeft >= size.

function clampBid(want, s) {
  if (s.capacityLeft < s.size) return null;
  const bid = Math.round(want);
  if (bid <= s.cost) return s.cost + 1 <= s.ceiling ? s.cost + 1 : null;
  return bid <= s.ceiling ? bid : null;
}

export const BOTS = [
  {
    id: 'sprint', name: 'Sprint', color: '#ffb454',
    blurb: 'Bids a hair above cost to win volume early.',
    bid(s) { return clampBid(s.cost + 1 + (s.size >= 4 ? 1 : 0), s); },
  },
  {
    id: 'marge', name: 'Marge', color: '#4dd0c4',
    blurb: 'Bids for margin: about 80% of the ceiling or passes.',
    bid(s) {
      const want = Math.max(s.cost + 3, Math.floor(s.ceiling * 0.8));
      return want <= s.ceiling ? clampBid(want, s) : null;
    },
  },
  {
    id: 'taktik-v1', name: 'Taktik v1', color: '#7aa2ff',
    blurb: 'Adapts to capacity and orders left; guards late capacity.',
    bid(s) {
      const pressure = s.capacityLeft / Math.max(1, s.ordersLeft);
      const share = pressure > 1.1 ? 0.55 : pressure > 0.7 ? 0.68 : 0.82;
      if (s.ordersLeft <= 4 && s.capacityLeft < s.size + 2) return null;
      return clampBid(Math.max(s.cost + 2, s.ceiling * share), s);
    },
  },
  {
    id: 'taktik-v2', name: 'Taktik v2', color: '#b48cff',
    blurb: 'v1 plus value density: cheap small orders get sharper bids.',
    bid(s) {
      const density = (s.ceiling - s.cost) / s.size;
      const pressure = s.capacityLeft / Math.max(1, s.ordersLeft);
      let share = pressure > 1.1 ? 0.5 : pressure > 0.7 ? 0.62 : 0.78;
      if (density >= 6) share -= 0.12;
      if (density <= 1.5 && s.ordersLeft > 6) return null;
      if (s.ordersLeft <= 3 && s.capacityLeft >= s.size) share = 0.45;
      return clampBid(Math.max(s.cost + 1, s.ceiling * share), s);
    },
  },
  {
    id: 'ledger', name: 'Ledger', color: '#8be26a',
    blurb: 'Only takes orders paying at least 3 profit per unit.',
    bid(s) {
      const want = s.cost + 3 * s.size;
      if (want > s.ceiling) return s.ordersLeft <= 5 ? clampBid(s.cost + 2, s) : null;
      return clampBid(Math.min(want, s.ceiling - 1), s);
    },
  },
  {
    id: 'zufall-fix', name: 'Zufall-fix', color: '#ff7a9c',
    blurb: 'Seeded pseudo-random bids — same seed, same bids.',
    bid(s) {
      if (s.capacityLeft < s.size || s.ceiling <= s.cost) return null;
      if (s.rng() < 0.12) return null;
      const span = s.ceiling - s.cost;
      return s.cost + 1 + Math.floor(s.rng() * span);
    },
  },
];

export function botById(id) {
  return BOTS.find((b) => b.id === id) || BOTS[0];
}
