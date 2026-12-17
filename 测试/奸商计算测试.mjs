import test from 'node:test';
import assert from 'node:assert/strict';
import { calculatePricing, calculateTaxPrices, calculateWithdrawal } from '../脚本/工具/奸商计算规则.js';
import { parseMerchantRates, validMerchantRates } from '../functions/api/_商家汇率.js';

const rates = { usdHkd: 8, cnyHkd: 1.1 };
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} != ${expected}`);

test('美元定价、固定费用与 s 系数', () => {
  const normal = calculatePricing(100, 'r', rates);
  assert.deepEqual(calculatePricing(100, 'f', rates), normal);
  near(normal.base, 104.7);
  near(normal.withdrawalPrice, 104.7 * 1.025 + 0.44);
  const special = calculatePricing(100, 's', rates);
  near(special.base, normal.base * 1.19);
  near(special.withdrawalPrice, normal.withdrawalPrice * 1.19);
  near(calculatePricing(125, 'r', rates).withdrawalPrice, (125 * 1.044 + 0.3) * 1.025);
  assert.equal(calculatePricing(100, 'r', null).withdrawalPrice, null);
});

test('人民币定价与税费场景', () => {
  const result = calculatePricing(100, 'x', null);
  assert.equal(result.currency, 'RMB');
  near(result.base, 101.6);
  assert.equal(result.withdrawalPrice, null);
  const taxes = calculateTaxPrices(result.taxBase, 0.01);
  assert.equal(taxes.length, 5);
  near(taxes[0].price, 101.6 / 0.975 / 0.99);
  near(taxes[4].price, 101.6 / 0.825 / 0.99);
  assert.equal(calculatePricing(-1, 'r', rates), null);
  assert.deepEqual(calculateTaxPrices(NaN), []);
});

test('提现费用以换算港元门槛计算', () => {
  const small = calculateWithdrawal(100, rates);
  near(small.hkd, 776.5);
  near(small.cny, 776.5 / 1.1);
  assert.equal(small.feeHkd, 3.5);
  const threshold = calculateWithdrawal(125, rates);
  assert.equal(threshold.feeHkd, 0);
  near(threshold.hkd, 975);
  assert.equal(calculateWithdrawal(100, { usdHkd: 8 }), null);
});

test('解析中银香港牌价并拒绝缺失或异常数据', () => {
  const html = `<table>
    <tr><td> 美元 </td><td> 7.81 </td><td>7.86</td></tr>
    <tr><td>人民币（在岸）</td><td>1.16</td><td>1.17</td></tr>
    </table>资料更新于香港时间：2026/12/17 10:52:59`;
  const parsed = parseMerchantRates(html);
  assert.deepEqual(parsed.usd, { sell: 7.81, buy: 7.86 });
  assert.deepEqual(parsed.cny, { sell: 1.16, buy: 1.17 });
  assert.equal(parsed.sourceUpdatedAt, '2026/12/17 10:52:59');
  assert.ok(validMerchantRates({ ...parsed, fetchedAt: '2026-12-17' }));
  assert.equal(parseMerchantRates('<tr><td>美元</td><td>7.8</td><td>7.9</td></tr>'), null);
  assert.equal(parseMerchantRates(html.replace('7.81', 'invalid')), null);
  assert.equal(validMerchantRates({ ...parsed, usd: { sell: 0, buy: 7 }, fetchedAt: 'now' }), false);
});
