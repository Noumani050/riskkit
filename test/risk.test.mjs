import { test } from "node:test";
import assert from "node:assert/strict";
import { positionSize, rewardRisk, fxPipValue, rMultiple, drawdown, tradeStatistics } from "../src/index.ts";

const base = {equity:10000,riskFraction:.01,stopDistance:10,tickSize:1,tickValue:1};
const near = (a,b) => assert.ok(Math.abs(a-b) < 1e-9, a+" != "+b);
test("linear position: $100 budget / $10 stop", () => assert.deepEqual(positionSize(base), {
  riskBudget:100,lossPerQuantity:10,quantity:10,estimatedLoss:100,unusedRiskBudget:0
}));
test("transaction costs lower position size", () => assert.equal(positionSize({...base,costPerQuantity:3}).quantity,7));
test("fractional quantity step rounds down", () => near(positionSize({...base,stopDistance:3,quantityStep:.25}).quantity,33.25));
test("fractional stop ticks round up", () => assert.equal(positionSize({...base,stopDistance:2.1}).lossPerQuantity,3));
test("too small budget gives zero position", () => assert.equal(positionSize({...base,equity:10}).quantity,0));
test("zero equity or risk returns zero", () => {
  assert.equal(positionSize({...base,equity:0}).quantity,0);
  assert.equal(positionSize({...base,riskFraction:0}).quantity,0);
});
test("reject invalid inputs", () => {
  for (const patch of [{equity:-1},{equity:NaN},{riskFraction:1.1},{riskFraction:-.1},{stopDistance:0},
    {tickSize:0},{tickValue:Infinity},{quantityStep:-1},{costPerQuantity:-3},{quantityStep:1e-100}])
    assert.throws(() => positionSize({...base,...patch}),RangeError);
});
test("budget invariant across 2400 deterministic parameter combinations", () => {
  for (let e=100;e<=1500;e+=100) for (const s of [.1,.25,.5,1]) for (let d=1;d<=40;d++) {
    const p=positionSize({...base,equity:e,quantityStep:s,stopDistance:d,costPerQuantity:.17});
    assert.ok(p.estimatedLoss <= p.riskBudget);
    assert.ok(p.quantity >= 0);
    near(p.quantity/s,Math.round(p.quantity/s));
    assert.ok((p.quantity+s)*p.lossPerQuantity >= p.riskBudget-1e-8);
  }
});
test("reward/risk symmetric long and short", () => {
  assert.equal(rewardRisk({side:"long",entry:100,stop:95,target:110}),2);
  assert.equal(rewardRisk({side:"short",entry:100,stop:105,target:90}),2);
});
test("reject inverted target or stop and zero risk", () => {
  for(const x of [{side:"long",entry:100,stop:100,target:105},{side:"long",entry:100,stop:95,target:90},
    {side:"short",entry:100,stop:95,target:90}]) assert.throws(()=>rewardRisk(x),RangeError);
});
test("FX pip value in same quote/account currency", () => near(fxPipValue(100000,.0001,1),10));
test("FX JPY pip converts using explicit quote-to-account rate", () => near(fxPipValue(100000,.01,1/150),1000/150));
test("FX mini position and zero size", () => {
  near(fxPipValue(10000,.0001,1),1);
  assert.equal(fxPipValue(0,.0001,1),0);
  assert.throws(()=>fxPipValue(1,.0001,0),RangeError);
});
test("R multiples", () => {
  assert.equal(rMultiple(-50,100),-.5); assert.equal(rMultiple(200,100),2);
  assert.throws(()=>rMultiple(100,0),RangeError);
});
test("drawdown tracks fractional peak and trough and current recovery", () => {
  const d=drawdown([100,120,90,108,125]);
  assert.deepEqual(d,{maxDrawdown:30,maxDrawdownFraction:.25,currentDrawdown:0,currentDrawdownFraction:0,peakIndex:1,troughIndex:2});
});
test("absolute and percentage drawdown maxima may differ", () => {
  const d=drawdown([100,50,1000,800]);
  assert.equal(d.maxDrawdown,200); assert.equal(d.maxDrawdownFraction,.5);
  assert.equal(d.peakIndex,0); assert.equal(d.troughIndex,1);
});
test("total loss, flat, monotonic curves", () => {
  assert.equal(drawdown([100,0]).maxDrawdownFraction,1);
  assert.equal(drawdown([100,100]).maxDrawdownFraction,0);
  assert.equal(drawdown([100,200]).maxDrawdown,0);
});
test("reject invalid equity series", () => {
  for(const x of [[],[0],[100,-1],[100,NaN]]) assert.throws(()=>drawdown(x),RangeError);
});
test("trade statistics with wins, losses and break-even", () => {
  assert.deepEqual(tradeStatistics([100,-50,0,150]),{trades:4,wins:2,losses:1,breakeven:1,winRate:.5,
    grossProfit:250,grossLoss:50,netPnl:200,expectancy:50,profitFactor:5});
});
test("empty and no-loss series use null profit factor", () => {
  assert.equal(tradeStatistics([]).winRate,null);
  assert.equal(tradeStatistics([1,2]).profitFactor,null);
  assert.equal(tradeStatistics([-1,-2]).profitFactor,0);
  assert.throws(()=>tradeStatistics([Infinity]),RangeError);
});
