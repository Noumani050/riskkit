# RiskKit

RiskKit is a small, dependency-free TypeScript library for deterministic trade-risk and performance calculations. It is designed for educational calculators, backtesting tools and trading journals where transparent formulas matter.

**Status:** Early-stage v0.1.0. Not a broker integration or validated production risk system.

## Get started

Node.js 22.18+ and npm are required for development.

```sh
git clone https://github.com/Noumani050/riskkit.git
cd riskkit
npm install
npm run check
```

The compiled ESM and type declarations are generated in `dist/`. To use the library locally in another Node project after building:

```sh
npm install /path/to/riskkit
```

No npm registry publication is claimed.

```ts
import { positionSize, rewardRisk, fxPipValue, drawdown, tradeStatistics, rMultiple } from "@noumani050/riskkit";

// Hypothetical linear contract: USD account, $10 per whole price-unit tick
const size = positionSize({
  equity: 10_000, riskFraction: 0.01,
  stopDistance: 5, tickSize: 1, tickValue: 10,
  quantityStep: 1, costPerQuantity: 2
});
// quantity = 1, estimatedLoss = $52, unusedRiskBudget = $48

rewardRisk({ side: "long", entry: 100, stop: 95, target: 110 }); // 2
fxPipValue(100_000, 0.0001, 1); // 10 USD for EUR/USD, USD account
rMultiple(-50, 100); // -0.5
drawdown([1000, 1200, 900, 1080]); // max fraction 0.25
tradeStatistics([100, -50, 0, 150]); // netPnl 200, profit factor 5
```

## API and formulas

| Export | Formula / behavior |
| --- | --- |
| `positionSize(input)` | Budget = equity × riskFraction. Modeled loss per quantity = ceil(stopDistance / tickSize) × tickValue + costPerQuantity. Floor the affordable quantity to the allowed increment. |
| `rewardRisk(input)` | Absolute reward distance / risk distance, after validating long/short geometry. Gross, before costs. |
| `fxPipValue(baseUnits, pipSize, quoteToAccount)` | Base units × pip size × account currency per quote currency. |
| `rMultiple(netPnl, initialRisk)` | Net realized P&L / positive initial monetary risk. |
| `drawdown(equity)` | Running peak minus equity; fraction = drawdown / running peak. Reports maximum absolute and fractional drawdown independently and current drawdown. Peak and trough indices refer to the maximum fractional drawdown. |
| `tradeStatistics(netPnls)` | Counts wins, losses and zero P&L; net P&L = gross profit − absolute gross loss; expectancy = net P&L / trade count; profit factor = gross profit / gross loss. Win rate includes break-even trades in denominator. Empty-series expectancy and win rate, and no-loss profit factor are null. |

All return values are numbers unless the documented result is nullable. Fractions are decimals, not percentages. Currency amounts must use one consistent account currency. Invalid or non-finite inputs and unrepresentable results throw `RangeError`.

### Example: EUR/USD and account currency

For a hypothetical 100,000-base-unit EUR/USD position, pip size 0.0001 and USD account, the pip value is USD 10. For USD/JPY and a USD account, at a hypothetical USD/JPY rate of 150, pip size 0.01 gives approximately USD 6.67 per pip for 100,000 base units. Supply the rate explicitly; the library fetches no prices.

### Example: XAU/USD

For a hypothetical gold CFD whose broker specifies 100 troy ounces per lot, a tick size of 0.01 USD/oz implies a tick value of USD 1 per lot. A 2 USD/oz stop approximates USD 200 of modeled loss per lot before costs. Broker specifications differ: always supply the actual tick size, tick value and quantity increment for the instrument.

### Limitations

- Uses JavaScript floating-point numbers, not exact monetary decimal arithmetic. Rounding is intentionally conservative near tick and quantity boundaries; it can leave a small unused budget. Do not treat computed quantities as an order instruction.
- Only linear contracts with constant monetary tick value are modeled. No inverse contracts, options, portfolio correlations, leverage/margin checks or liquidation calculations.
- Costs are caller estimates. Gaps, slippage, currency-rate changes and execution fees may cause actual losses to exceed estimates.
- Drawdown does not adjust for external cash flows. Provide a cash-flow-adjusted series if appropriate.
- These are mathematical utilities, not financial advice or investment recommendations. Independently verify contract specifications and results before any live use.

## Development and tests

```sh
npm test                # Run the source tests using native Node TypeScript stripping
npm run build           # Compile and generate declarations
npm run check           # Build and run tests
```

Tests cover exact worked examples, invalid inputs, long/short symmetry, FX conversion, drawdown and trade-statistics edge cases, and a deterministic grid of 2,400 position-size inputs.

Contributions are welcome: open an issue with reproducible inputs and expected results, or submit a pull request with a focused test. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

MIT. See [LICENSE](LICENSE).
