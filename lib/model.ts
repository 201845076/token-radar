// Token Radar — the value model and the board it builds (model version radar-3).
//
// The board ranks every protocol in the snapshot that records no token and is not a
// wrapped, staked or bridged product of a token that already trades, and not a
// centralised exchange or a versioned pool. The snapshot's watchlist is the floor:
// all 40 of its slugs are ranked, and the board adds every other protocol the same
// rule keeps, floor or not — including 20 above the $50M floor that the watchlist
// leaves out (the largest pre-token protocol in the file is one of them).
//
// Implied value is computed from the snapshot's own figures, never from a list of
// names. Launched tokens are the comparables: for each category, the median
// market-cap-per-dollar-of-TVL among the snapshot's launched tokens in that
// category, clamped to [0.05, 1.00]. A category with fewer than 3 launched tokens
// does NOT set its own multiple — one token's ratio is too noisy to price a whole
// category, and a single outlier would dominate it — so those rows use the global
// median instead, and the board says so on each row. A protocol's implied value is
//
//   implied = TVL x category multiple x growth multiplier x maturity multiplier
//
// where the growth multiplier follows its 7-day TVL change (clamped to -60..+120%,
// half weight) and the maturity multiplier follows how long it has run with no
// token (0.60 at launch, rising to 1.00 after three years; unknown age counts as
// one year). The multiple is a circulating-market-cap multiple, so the implied
// value is a conservative estimate: a new token's fully-diluted value at launch
// would typically exceed its circulating market cap.
//
// Farm plans are derived from each protocol's own record (category, chains, TVL,
// age): the action fits the category, the capital fits the TVL, the hold fits the
// age. Every step states what it costs and how long it takes.

/** One protocol as the sealed snapshot carries it: exactly ten fields. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's constants, stated on the dashboard. */
export interface ModelConstants {
  min_sample: number;
  multiple_floor: number;
  multiple_cap: number;
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
}

export const MODEL: ModelConstants = {
  min_sample: 3,
  multiple_floor: 0.05,
  multiple_cap: 1.0,
  growth_weight: 0.5,
  growth_floor: -60,
  growth_cap: 120,
  maturity_floor: 0.6,
  maturity_range: 0.4,
  maturity_days: 1095,
  unknown_age_days: 365,
};

export const MODEL_VERSION = 'radar-3';

/** How many live-token protocols the dashboard's Live view carries, by market cap. */
export const LIVE_ROWS = 24;

/** One category's comparable multiple, derived from the snapshot's launched tokens. */
export interface CategoryMultiple {
  category: string;
  n: number;
  median: number;
  used: number;
}

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** One row of board.json. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  age_days: number | null;
  implied_value_usd: number;
  on_watchlist: boolean;
  model: {
    category_multiple: number;
    /** 'category' when the category's own median is used, 'global' when the global median is used instead. */
    multiple_source: string;
    /** How many launched tokens the category has in the snapshot (0 when none). */
    multiple_n: number;
    /** The category's own median multiple, or null when the category has no launched token. */
    multiple_category_median: number | null;
    base_usd: number;
    growth_pct: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    age_days: number | null;
  };
  farm_steps: string[];
}

/** The dashboard's compact view of one row. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  on_watchlist: boolean;
  category_multiple: number;
  multiple_source: string;
  multiple_n: number;
  multiple_category_median: number | null;
  growth_multiplier: number;
  maturity_multiplier: number;
  farm_steps: string[];
  /** The same plan as structured steps, so the dashboard can show each step's cost and time. */
  farm_plan: FarmStep[];
}

/** A live-token protocol: it already trades, so the board shows the market's own value. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** One reason protocols were set aside, with its count. */
export interface SetAsideReason {
  reason: string;
  count: number;
}

/** Everything the dashboard renders. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  global_multiple: number;
  comparables: CategoryMultiple[];
  watchlist_size: number;
  board_size: number;
  early_size: number;
  above_floor_not_watchlist: number;
  live_size: number;
  set_aside_total: number;
  set_aside: SetAsideReason[];
  total_implied_usd: number;
  rows: RadarRow[];
  live: LiveRow[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** The median of a non-empty list of numbers. */
function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)]!;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/**
 * The comparables: for every category, the median market-cap-per-dollar-of-TVL
 * among the snapshot's launched tokens in that category. Categories with fewer
 * than `min_sample` launched tokens fall back to the global median. The multiple
 * actually used for a category is clamped to [multiple_floor, multiple_cap].
 */
export function categoryMultiples(protocols: SnapshotProtocol[], model: ModelConstants = MODEL): { byCategory: Map<string, number>; global: number; table: CategoryMultiple[] } {
  const launched = protocols.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0);
  const global = median(launched.map((p) => p.mcap_usd! / p.tvl_usd));
  const byCat = new Map<string, number[]>();
  for (const p of launched) {
    const key = p.category ?? 'Uncategorised';
    const list = byCat.get(key);
    if (list) list.push(p.mcap_usd! / p.tvl_usd);
    else byCat.set(key, [p.mcap_usd! / p.tvl_usd]);
  }
  const clamp = (n: number): number => Math.min(model.multiple_cap, Math.max(model.multiple_floor, n));
  const byCategory = new Map<string, number>();
  const table: CategoryMultiple[] = [];
  for (const [category, ratios] of [...byCat.entries()].sort((a, b) => b[1].length - a[1].length)) {
    const med = median(ratios);
    const used = ratios.length >= model.min_sample ? clamp(med) : clamp(global);
    byCategory.set(category, used);
    table.push({ category, n: ratios.length, median: Math.round(med * 1000) / 1000, used: Math.round(used * 1000) / 1000 });
  }
  return { byCategory, global, table };
}

/** The multipliers and the implied value one protocol gets. */
export function impliedValue(
  protocol: SnapshotProtocol,
  asOf: string,
  multiple: number,
  model: ModelConstants,
): { implied: number; base: number; growthPct: number; growthMult: number; maturityMult: number; age: number | null } {
  const age = ageDays(asOf, protocol.listed_at);
  const rawGrowth = finite(protocol.change_7d, 0);
  const growthPct = Math.min(model.growth_cap, Math.max(model.growth_floor, rawGrowth));
  const growthMult = 1 + (growthPct / 100) * model.growth_weight;
  const ageForModel = age ?? model.unknown_age_days;
  const maturityMult = model.maturity_floor + (Math.min(Math.max(ageForModel, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
  const base = protocol.tvl_usd * multiple;
  const implied = Math.max(1, Math.round(base * growthMult * maturityMult));
  return { implied, base: Math.round(base), growthPct, growthMult, maturityMult, age };
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** Categories that are a wrapped, staked or bridged product of a token that already trades. */
const EXCLUDED_CATEGORIES = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);

/** Names that begin with a centralised exchange's name. */
const EXCHANGE_PREFIX = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/;

/** A whole word wrapped, staked or staking anywhere in the name. */
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/**
 * Why a pre-token protocol is NOT a token launch to rank, or null when it is one.
 * The watchlist's own rule, minus the TVL floor: a wrapped, staked or bridged
 * product of a token that already trades, a centralised exchange, or a versioned
 * pool of another protocol.
 */
export function exclusionReason(p: SnapshotProtocol): string | null {
  if (!isPreToken(p)) return 'token already trades';
  if (EXCLUDED_CATEGORIES.has(p.category ?? '')) return `category ${p.category}`;
  if (VERSIONED.test(p.name)) return 'versioned pool';
  if (WRAPPED_WORD.test(p.name)) return 'wrapped or staked product';
  if (EXCHANGE_PREFIX.test(p.name)) return 'centralised exchange';
  return null;
}

/** Whether a protocol is one the board may rank. */
export function isRankable(p: SnapshotProtocol): boolean {
  return exclusionReason(p) === null;
}

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 1_000_000_000) return 250;
  if (p.tvl_usd >= 100_000_000) return 150;
  if (p.tvl_usd >= 10_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 45;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** "a" or "an" before a name. */
function article(name: string): string {
  return /^[AEIOUaeiou]/.test(name) ? 'an' : 'a';
}

/**
 * The category's one action, in words a farmer can follow. The checks are exact
 * enough to tell lookalike names apart: 'Indexes' is not a Dex ('dex' hides
 * inside 'indexes'), and 'Chain' is not an AI protocol ('ai' hides inside
 * 'chain'), so those two are matched on their own words before the loose checks.
 */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Supply $${capital} of USDC to ${name} on ${chain} and keep the position open.`;
  if (c.includes('index')) return `Buy $${capital} of ${name}'s index token on ${chain} and hold it.`;
  if (c.includes('dexs') || c.includes('leveraged farm')) return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} and keep the position open.`;
  if (c.includes('yield') && !c.includes('aggregator')) return `Deposit $${capital} into ${name}'s highest-yield vault on ${chain} and keep the shares.`;
  if (c.includes('yield aggregator') || c.includes('allocator') || c.includes('curator')) return `Deposit $${capital} into ${article(name)} ${name} vault on ${chain} and keep the shares.`;
  if (c.includes('bridge')) return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds in its app.`;
  if (c.includes('basis')) return `Open a $${capital} basis position on ${name} on ${chain} (long spot, short the perpetual) and keep the hedge.`;
  if (c.includes('btc')) return `Deposit $${capital} of BTC (or a BTC-backed asset) into ${name} on ${chain} and keep the position open.`;
  if (c.includes('cedefi')) return `Deposit $${capital} of USDC into ${name}'s CeFi-managed vault on ${chain} and keep the shares.`;
  if (c === 'farm') return `Deposit $${capital} into ${name}'s highest-yield farm on ${chain} and keep the position.`;
  if (c === 'chain') return `Bridge $${capital} of USDC to ${chain} through ${name} and use the funds in its app.`;
  if (c.includes('liquidity manager')) return `Deposit $${capital} into ${name}'s managed liquidity position on ${chain} and keep the shares.`;
  if (c.includes('governance')) return `Deposit $${capital} into ${name} on ${chain} and vote in its governance.`;
  if (c.includes('otc')) return `Fill one OTC trade of about $${capital} through ${name} on ${chain}.`;
  if (c.includes('staking') || c.includes('restak')) return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt.`;
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('options')) return `Deposit $${capital} of USDC as margin on ${name} and open one small hedge.`;
  if (c.includes('prediction')) return `Fund $${capital} and place one market position on ${name}.`;
  if (c.includes('stable') || c.includes('algo-stable')) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain}.`;
  if (c.includes('rwa')) return `Mint $${capital} of the protocol's yield-bearing asset on ${chain} and hold it.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy.`;
  if (c.includes('launchpad')) return `Stake $${capital} to join ${name}'s next launch on ${chain} and complete its tasks.`;
  if (c.includes('payment') || c.includes('card')) return `Spend $${capital} through ${name} on ${chain} and keep the receipts.`;
  if (c.includes('nft')) return `List or buy one item through ${name} on ${chain} for about $${capital}.`;
  if (c.startsWith('ai') || c.includes(' ai') || c.includes('agent')) return `Run $${capital} of usage through ${name} on ${chain} and keep the account active.`;
  if (c.includes('privacy')) return `Move $${capital} through ${name} on ${chain} and keep the transaction record.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/** A second, category-flavoured action for the weekly step. */
function weeklyActionFor(p: SnapshotProtocol): string {
  const c = (p.category ?? '').toLowerCase();
  if (c.includes('lend') || c.includes('cdp')) return 'a deposit, a borrow or a repayment';
  if (c.includes('dexs') || c.includes('yield')) return 'a swap, a deposit or a claim';
  if (c.includes('bridge')) return 'a bridge or a swap on the destination chain';
  if (c.includes('basis')) return 'a hedge rebalance or a funding payment';
  if (c.includes('btc')) return 'a BTC deposit or a claim';
  if (c === 'chain') return 'a transaction or a bridge';
  if (c.includes('governance')) return 'a deposit or a vote';
  if (c === 'farm') return 'a deposit or a harvest';
  if (c.includes('perpetual') || c.includes('derivative')) return 'a small trade or a funding payment';
  if (c.includes('prediction')) return 'a market position or a claim';
  if (c.includes('stable')) return 'a mint, a redeem or a swap';
  return 'a deposit, a swap or a vote';
}

/**
 * A second, distinct action for the same position, so the plan is more than one
 * move repeated: a borrow against a lending deposit, a swap after a liquidity
 * deposit, a claim and re-deposit in a vault, a re-hedge on a perpetual, and so
 * on — each one fits the category, and each states its own cost and time.
 */
function secondActionFor(p: SnapshotProtocol, capital: number, chain: string): FarmStep {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return { text: `Borrow a small amount against the deposit on ${name} and repay it before the hold ends.`, cost: 'about $2 of gas, and the borrow stays collateralised', time: '20 minutes' };
  if (c.includes('index')) return { text: `Rebalance the index holding on ${name} once a month.`, cost: 'about $3 of gas', time: '10 minutes a month' };
  if (c.includes('dexs') || c.includes('leveraged farm')) return { text: `Swap a small amount of USDC for the pool's other asset on ${name} to register trading activity.`, cost: 'about $3 of gas plus the swap fee', time: '10 minutes' };
  if (c.includes('yield') || c.includes('allocator') || c.includes('curator')) return { text: `Claim the vault's rewards on ${name} and re-deposit them once a month.`, cost: 'about $3 of gas', time: '10 minutes' };
  if (c.includes('bridge')) return { text: `Use the bridged funds for one swap on the destination chain.`, cost: 'about $3 of gas', time: '10 minutes' };
  if (c.includes('basis')) return { text: `Rebalance the hedge on ${name} once a week so the spot and short legs stay even.`, cost: 'about $3 of gas', time: '15 minutes a week' };
  if (c.includes('btc')) return { text: `Move a second BTC deposit into ${name} after a week.`, cost: 'about $2 of gas', time: '10 minutes' };
  if (c.includes('cedefi')) return { text: `Withdraw a small test amount from the vault and re-deposit it to confirm it is liquid.`, cost: 'about $2 of gas', time: '10 minutes' };
  if (c === 'farm') return { text: `Harvest the farm's rewards on ${name} once and re-deposit them.`, cost: 'about $3 of gas', time: '10 minutes' };
  if (c === 'chain') return { text: `Bridge a second, smaller amount to ${chain} after a week to show repeat activity.`, cost: 'about $2 of gas', time: '10 minutes' };
  if (c.includes('liquidity manager')) return { text: `Rebalance the managed position on ${name} once halfway through the hold.`, cost: 'about $3 of gas', time: '15 minutes' };
  if (c.includes('governance')) return { text: `Vote in a second governance proposal on ${name} before the hold ends.`, cost: 'about $2 of gas', time: '10 minutes' };
  if (c.includes('otc')) return { text: `Fill a second OTC trade of about half the first amount through ${name}.`, cost: 'about $2 of gas', time: '15 minutes' };
  if (c.includes('staking') || c.includes('restak')) return { text: `Check the staking rewards on ${name} once a month and restake what accrues.`, cost: 'about $2 of gas', time: '10 minutes' };
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('options')) return { text: `Close the hedge on ${name} and open a fresh one halfway through the hold.`, cost: 'about $3 of gas plus the trade fee', time: '15 minutes' };
  if (c.includes('prediction')) return { text: `Settle the first market on ${name} and place a second position.`, cost: 'about $2 of gas', time: '15 minutes' };
  if (c.includes('stable')) return { text: `Redeem half the stable asset through ${name} once and re-mint it.`, cost: 'about $3 of gas', time: '15 minutes' };
  if (c.includes('rwa')) return { text: `Claim the asset's yield on ${name} monthly and hold the receipt.`, cost: 'about $3 of gas', time: '10 minutes' };
  if (c.includes('insurance')) return { text: `Renew the cover on ${name} once before it lapses.`, cost: 'the renewal premium, about $10', time: '10 minutes' };
  if (c.includes('launchpad')) return { text: `Vote in the launch's allocation round on ${name} once.`, cost: 'about $2 of gas', time: '10 minutes' };
  if (c.includes('payment') || c.includes('card')) return { text: `Make a second purchase through ${name} and keep the receipt.`, cost: 'the purchase itself, about $25', time: '10 minutes' };
  if (c.includes('nft')) return { text: `List one item through ${name} for a week.`, cost: 'about $2 of gas', time: '10 minutes' };
  if (c.startsWith('ai') || c.includes(' ai') || c.includes('agent')) return { text: `Run a second task through ${name} halfway through the hold.`, cost: 'about $5 of usage', time: '15 minutes' };
  if (c.includes('privacy')) return { text: `Move a second amount through ${name} after a week.`, cost: 'about $3 of gas', time: '10 minutes' };
  return { text: `Repeat the main action on ${name} once with half the capital to deepen the activity.`, cost: 'about $2 of gas', time: '10 minutes' };
}

/**
 * A protocol's farm plan: seven steps, each an action with a cost and a time. The
 * plan is derived from the protocol's own record (category, chains, TVL, age),
 * never from a hand-written list of names.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const action = actionFor(p, capital, chain);
  const weekly = weeklyActionFor(p);
  const second = secondActionFor(p, capital, chain);
  const gas = capital >= 150 ? 8 : 4;
  return [
    {
      text: `Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.`,
      cost: 'under $3 of gas for the first transaction',
      time: '5 minutes',
    },
    { text: action, cost: `$${capital} of capital and about $${gas} of gas`, time: '15 minutes to set up' },
    {
      text: `Make one qualifying action each week, such as ${weekly}, so the wallet stays active.`,
      cost: 'about $2 of gas a week',
      time: '10 minutes a week',
    },
    {
      text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot.`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
    },
    second,
    {
      text: `Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.`,
      cost: 'no fee to check, and never pay to claim',
      time: '10 minutes',
    },
    {
      text: `Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.`,
      cost: 'nothing but the log',
      time: '5 minutes',
    },
  ];
}

/** The live-token protocols, by market cap, for the dashboard's Live view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
    }));
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; multiples: { byCategory: Map<string, number>; global: number; table: CategoryMultiple[] }; plans: Map<string, FarmStep[]> } {
  const multiples = categoryMultiples(snapshot.protocols, model);
  const tableByCat = new Map(multiples.table.map((t) => [t.category, t]));
  const watchlist = new Set(snapshot.watchlist);
  const chosen = snapshot.protocols.filter(isRankable);
  const scored = chosen.map((p) => {
    const key = p.category ?? 'Uncategorised';
    const fromCat = multiples.byCategory.get(key);
    const multiple = fromCat !== undefined ? fromCat : Math.min(model.multiple_cap, Math.max(model.multiple_floor, multiples.global));
    // The source is the truth about the multiple, not the category's presence in
    // the table: a category with fewer than min_sample launched tokens is priced
    // on the global median even though its own median exists in the table.
    const t = tableByCat.get(key);
    const catN = t ? t.n : 0;
    const catMedian = t ? t.median : null;
    const source = catN >= model.min_sample ? 'category' : 'global';
    const v = impliedValue(p, snapshot.as_of, multiple, model);
    return { p, multiple, source, catN, catMedian, ...v };
  });
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  const plans = new Map<string, FarmStep[]>();
  const board: BoardRow[] = scored.map((s, i) => {
    const steps = farmSteps(s.p, s.age);
    plans.set(s.p.slug, steps);
    return {
      rank: i + 1,
      slug: s.p.slug,
      name: s.p.name,
      category: s.p.category,
      chains: s.p.chains,
      tvl_usd: s.p.tvl_usd,
      change_7d: s.p.change_7d,
      mcap_usd: s.p.mcap_usd,
      listed_at: s.p.listed_at,
      gecko_id: s.p.gecko_id,
      symbol: s.p.symbol,
      token_status: 'pre-token',
      age_days: s.age,
      implied_value_usd: s.implied,
      on_watchlist: watchlist.has(s.p.slug),
      model: {
        category_multiple: round4(s.multiple),
        multiple_source: s.source,
        multiple_n: s.catN,
        multiple_category_median: s.catMedian,
        base_usd: s.base,
        growth_pct: s.growthPct,
        growth_multiplier: round4(s.growthMult),
        maturity_multiplier: round4(s.maturityMult),
        age_days: s.age,
      },
      farm_steps: steps.map(stepText),
    };
  });
  return { board, multiples, plans };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const { board, multiples, plans } = buildBoard(snapshot, model);
  const live = liveRows(snapshot);
  const watchlist = new Set(snapshot.watchlist);
  const early = board.filter((r) => !watchlist.has(r.slug)).length;
  const aboveFloor = board.filter((r) => !watchlist.has(r.slug) && r.tvl_usd >= snapshot.floor_usd).length;
  const reasons = new Map<string, number>();
  let setAsideTotal = 0;
  for (const p of snapshot.protocols) {
    if (!isPreToken(p)) continue; // protocols whose token already trades are the Live view, not set aside
    const reason = exclusionReason(p);
    if (reason !== null) {
      setAsideTotal++;
      reasons.set(reason, (reasons.get(reason) ?? 0) + 1);
    }
  }
  const setAside: SetAsideReason[] = [...reasons.entries()]
    .map(([reason, count]) => ({ reason, count }))
    .sort((a, b) => b.count - a.count);
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    global_multiple: Math.round(multiples.global * 1000) / 1000,
    comparables: multiples.table,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    above_floor_not_watchlist: aboveFloor,
    live_size: live.length,
    set_aside_total: setAsideTotal,
    set_aside: setAside,
    total_implied_usd: board.reduce((sum, r) => sum + r.implied_value_usd, 0),
    rows: board.map((row) => ({
      rank: row.rank,
      slug: row.slug,
      name: row.name,
      category: row.category,
      chains: row.chains,
      tvl_usd: row.tvl_usd,
      change_7d: row.change_7d,
      mcap_usd: row.mcap_usd,
      listed_at: row.listed_at,
      age_days: row.age_days,
      implied_value_usd: row.implied_value_usd,
      on_watchlist: row.on_watchlist,
      category_multiple: row.model.category_multiple,
      multiple_source: row.model.multiple_source,
      multiple_n: row.model.multiple_n,
      multiple_category_median: row.model.multiple_category_median,
      growth_multiplier: row.model.growth_multiplier,
      maturity_multiplier: row.model.maturity_multiplier,
      farm_steps: row.farm_steps,
      farm_plan: plans.get(row.slug) ?? [],
    })),
    live,
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0 || r.implied_value_usd > 100_000_000_000_000) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
