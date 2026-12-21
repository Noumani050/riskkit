/** Pure, deterministic calculations. Currency conversion and contract specs are caller supplied. */
function finite(name: string, value: number): number {
  if (!Number.isFinite(value)) throw new RangeError(name + " must be finite");
  return value;
}

function nonnegative(name: string, value: number): number {
  finite(name, value);
  if (value < 0) throw new RangeError(name + " must be nonnegative");
  return value;
}

function positive(name: string, value: number): number {
  finite(name, value);
  if (value <= 0) throw new RangeError(name + " must be positive");
  return value;
}

export interface PositionSizeInput {
  /** Account equity in account currency. */
  equity: number;
  /** Fraction of equity, e.g. 0.01 = 1%. */
  riskFraction: number;
  /** Absolute entry-to-stop distance in price units. */
  stopDistance: number;
  /** Minimum price increment (e.g. 0.01 for a particular gold contract). */
  tickSize: number;
  /** Account-currency value of one tick for quantity 1. */
  tickValue: number;
  /** Quantity increment, e.g. 0.01 lots or 1 share. Default 1. */
  quantityStep?: number;
  /** Estimated round-trip costs in account currency per quantity 1. */
  costPerQuantity?: number;
}

export interface PositionSizeResult {
  riskBudget: number;
  lossPerQuantity: number;
  quantity: number;
  estimatedLoss: number;
  unusedRiskBudget: number;
}

/** Sizes a linear instrument so modeled stop loss + costs do not exceed budget.
 * Stop distance rounds up to whole ticks and quantity rounds down to increments.
 * Does not model margin, gaps, changing conversion rates, or actual execution.
 */
export function positionSize(input: PositionSizeInput): PositionSizeResult {
  const equity = nonnegative("equity", input.equity);
  const fraction = nonnegative("riskFraction", input.riskFraction);
  if (fraction > 1) throw new RangeError("riskFraction must be at most 1");
  const step = positive("quantityStep", input.quantityStep ?? 1);
  const distance = positive("stopDistance", input.stopDistance);
  const tickSize = positive("tickSize", input.tickSize);
  const tickValue = positive("tickValue", input.tickValue);
  const costs = nonnegative("costPerQuantity", input.costPerQuantity ?? 0);
  const ticks = Math.ceil(positive("stop ticks", distance / tickSize));
  const lossPerQuantity = positive("lossPerQuantity", ticks * tickValue + costs);
  const riskBudget = finite("riskBudget", equity * fraction);
  const lossPerStep = positive("lossPerStep", lossPerQuantity * step);
  let increments = Math.floor(riskBudget / lossPerStep);
  if (!Number.isSafeInteger(increments)) throw new RangeError("quantity increments exceed safe integer precision");
  let quantity = finite("quantity", increments * step);
  let estimatedLoss = finite("estimatedLoss", quantity * lossPerQuantity);
  // Floating-point multiplication can place an exact boundary a little over budget.
  if (estimatedLoss > riskBudget && increments > 0) {
    increments--;
    quantity = finite("quantity", increments * step);
    estimatedLoss = finite("estimatedLoss", quantity * lossPerQuantity);
  }
  if (estimatedLoss > riskBudget) throw new RangeError("cannot represent safe quantity");
  return { riskBudget, lossPerQuantity, quantity, estimatedLoss, unusedRiskBudget: riskBudget - estimatedLoss };
}

export type Side = "long" | "short";

export interface RewardRiskInput {
  side: Side;
  entry: number;
  stop: number;
  target: number;
}

/** Gross reward/risk ratio before costs; stop and target must be on correct sides. */
export function rewardRisk({ side, entry, stop, target }: RewardRiskInput): number {
  finite("entry", entry); finite("stop", stop); finite("target", target);
  if (side !== "long" && side !== "short") throw new RangeError("invalid side");
  const risk = positive("risk distance", side === "long" ? entry - stop : stop - entry);
  const reward = positive("reward distance", side === "long" ? target - entry : entry - target);
  return positive("rewardRisk", reward / risk);
}

/** Value of a pip in account currency for a specified FX base-unit position.
 * quoteToAccount is account currency per unit of quote currency (1 if identical).
 */
export function fxPipValue(baseUnits: number, pipSize: number, quoteToAccount: number): number {
  return finite("pip value", nonnegative("baseUnits", baseUnits) *
    positive("pipSize", pipSize) * positive("quoteToAccount", quoteToAccount));
}

/** Realized net outcome measured in units of the original monetary risk. */
export function rMultiple(netPnl: number, initialRisk: number): number {
  return finite("R multiple", finite("netPnl", netPnl) / positive("initialRisk", initialRisk));
}

export interface DrawdownResult {
  maxDrawdown: number;
  maxDrawdownFraction: number;
  currentDrawdown: number;
  currentDrawdownFraction: number;
  /** Indices of the peak and trough for maximum percentage drawdown. */
  peakIndex: number;
  troughIndex: number;
}

/** Equity observations in chronological order; positive initial, nonnegative thereafter.
 * Absolute and fractional maxima can occur during different peak-to-trough episodes.
 * Cash deposits/withdrawals are not adjusted.
 */
export function drawdown(equity: readonly number[]): DrawdownResult {
  let peak = positive("initial equity", equity[0] ?? NaN);
  let peakIndex = 0, maxPeak = 0, maxTrough = 0;
  let maxDrawdown = 0, maxDrawdownFraction = 0, currentDrawdown = 0, currentDrawdownFraction = 0;
  for (let i = 0; i < equity.length; i++) {
    const value = nonnegative("equity observation", equity[i] ?? NaN);
    if (value > peak) { peak = value; peakIndex = i; }
    currentDrawdown = peak - value;
    currentDrawdownFraction = currentDrawdown / peak;
    maxDrawdown = Math.max(maxDrawdown, currentDrawdown);
    if (currentDrawdownFraction > maxDrawdownFraction) {
      maxDrawdownFraction = currentDrawdownFraction;
      maxPeak = peakIndex; maxTrough = i;
    }
  }
  return { maxDrawdown, maxDrawdownFraction, currentDrawdown, currentDrawdownFraction,
    peakIndex: maxPeak, troughIndex: maxTrough };
}

export interface TradeStatistics {
  trades: number;
  wins: number;
  losses: number;
  breakeven: number;
  winRate: number | null;
  grossProfit: number;
  grossLoss: number;
  netPnl: number;
  expectancy: number | null;
  /** null if there are no losses, including no trades. */
  profitFactor: number | null;
}

/** Descriptive statistics for a chronological series of realized net P&Ls in one currency. */
export function tradeStatistics(netPnls: readonly number[]): TradeStatistics {
  let wins = 0, losses = 0, breakeven = 0, grossProfit = 0, grossLoss = 0;
  for (const amount of netPnls) {
    finite("trade P&L", amount);
    if (amount > 0) { wins++; grossProfit = finite("grossProfit", grossProfit + amount); }
    else if (amount < 0) { losses++; grossLoss = finite("grossLoss", grossLoss - amount); }
    else breakeven++;
  }
  const trades = netPnls.length;
  const netPnl = finite("netPnl", grossProfit - grossLoss);
  return { trades, wins, losses, breakeven, winRate: trades ? wins / trades : null,
    grossProfit, grossLoss, netPnl, expectancy: trades ? netPnl / trades : null,
    profitFactor: grossLoss ? finite("profitFactor", grossProfit / grossLoss) : null };
}
