// Six built-in BotArena bots. Interface: { id, name, color, blurb, bid(state) }.
// bid(state) returns an integer bid, or null to pass. State fields:
// size, ceiling, cost, capacityLeft, foeCapacityLeft, ordersLeft, orderIndex,
// score, foeScore, seat, seed, playing, rng (seeded, deterministic).

function bidAtMargin(state, margin) {
  if (state.capacityLeft < state.size) return null;
  const bid = state.cost + margin;
  return bid <= state.ceiling ? bid : null;
}

// Ledger v1: the plain baseline — always asks cost + 6, never skips an order.
export function ledgerV1Bid(state) {
  return bidAtMargin(state, 6);
}

// Ledger v2: skips bulky thin orders, asks ~70% of the headroom while
// capacity is precious, then discounts late to spend what is left.
export function ledgerV2Bid(state) {
  if (state.capacityLeft < state.size) return null;
  const headroom = state.ceiling - state.cost;
  if (headroom < 2) return null;
  const late = state.ordersLeft <= 7;
  if (!late && state.size >= 4 && headroom < 13) return null;
  if (!late && headroom / state.size < 1.6 && state.capacityLeft <= 16) return null;
  let margin = Math.max(7, Math.round(headroom * 0.7));
  if (late) margin = Math.max(3, Math.round(headroom * 0.45));
  return bidAtMargin(state, Math.min(headroom, margin));
}

// Penny: undercuts at cost + 3, but only on small orders it can churn.
export function pennyBid(state) {
  if (state.size > 2 && state.ordersLeft > 5) return null;
  return bidAtMargin(state, 3);
}

// Baron: only rich ceilings, bids ceiling - 2; rare wins, fat profit.
export function baronBid(state) {
  if (state.capacityLeft < state.size || state.ceiling < 14) return null;
  const bid = state.ceiling - 2;
  return bid > state.cost ? bid : null;
}

// Miser: guards capacity for small orders and rich ceilings only.
export function miserBid(state) {
  if (state.capacityLeft < state.size) return null;
  const rich = state.ceiling - state.cost >= 9;
  if (state.size > 2 && !rich && state.ordersLeft > 6) return null;
  return bidAtMargin(state, rich ? 5 : 3);
}

// Gambler: seeded-random margin 4-11, so replays still reproduce exactly.
export function gamblerBid(state) {
  if (state.capacityLeft < state.size) return null;
  if (state.size >= 5 && state.ordersLeft > 6) return null;
  return bidAtMargin(state, 4 + Math.floor(state.rng() * 8));
}

export const BOTS = [
  { id: 'ledger-v1', name: 'Ledger v1', color: '#8a94a6', blurb: 'Baseline: always cost + 6, never skips.', bid: ledgerV1Bid },
  { id: 'ledger-v2', name: 'Ledger v2', color: '#ffb02e', blurb: 'Skips bulky thin orders, asks 70% of headroom, discounts late.', bid: ledgerV2Bid },
  { id: 'penny', name: 'Penny', color: '#39d98a', blurb: 'Undercutter: cost + 3 on small orders only.', bid: pennyBid },
  { id: 'baron', name: 'Baron', color: '#c792ff', blurb: 'Rich ceilings only, bids ceiling - 2.', bid: baronBid },
  { id: 'miser', name: 'Miser', color: '#4cc3ff', blurb: 'Guards capacity for small or rich orders.', bid: miserBid },
  { id: 'gambler', name: 'Gambler', color: '#ff6b81', blurb: 'Seeded-random margin 4-11, still replayable.', bid: gamblerBid },
];

export function botById(id) {
  return BOTS.find((bot) => bot.id === id) || BOTS[0];
}
