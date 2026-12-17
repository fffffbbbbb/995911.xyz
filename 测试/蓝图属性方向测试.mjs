import test from 'node:test';
import assert from 'node:assert/strict';
import { blueprintEffectStyle } from '../脚本/工具/蓝图属性方向.js';

test('所有修正按原始正负号着色', () => {
  for (const value of [40, 7.5, 0.01]) assert.equal(blueprintEffectStyle(value), 'positive');
  for (const value of [-40, -7.5, -0.01]) assert.equal(blueprintEffectStyle(value), 'negative');
  for (const value of [0, -0, NaN, undefined]) assert.equal(blueprintEffectStyle(value), 'neutral');
});
