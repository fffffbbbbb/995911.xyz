import test from 'node:test';
import assert from 'node:assert/strict';
import { blueprintEffectStyle } from '../脚本/工具/蓝图属性方向.js';

test('普通修正按原始正负号着色', () => {
  for (const value of [40, 7.5, 0.01]) assert.equal(blueprintEffectStyle(value), 'positive');
  for (const value of [-40, -7.5, -0.01]) assert.equal(blueprintEffectStyle(value), 'negative');
  for (const value of [0, -0, NaN, undefined]) assert.equal(blueprintEffectStyle(value), 'neutral');
});

test('仅枪口上跳和量子燃料消耗反转百分比颜色', () => {
  for (const key of ['weapon_recoil_kick', 'quantum_fuelrequirement']) {
    assert.equal(blueprintEffectStyle(40, key), 'negative');
    assert.equal(blueprintEffectStyle(-40, key), 'positive');
    assert.equal(blueprintEffectStyle(0, key), 'neutral');
  }
  assert.equal(blueprintEffectStyle(40, 'weapon_recoil_handling'), 'positive');
  assert.equal(blueprintEffectStyle(-40, 'weapon_recoil_handling'), 'negative');
});
