import test from 'node:test';
import assert from 'node:assert/strict';
import { blueprintEffectDirection, blueprintEffectTone } from '../脚本/工具/蓝图属性方向.js';

test('较低的修正值有利时，正数为减益，负数为增益', () => {
  for (const key of ['weapon_recoil_kick', 'weapon_recoil_handling', 'weapon_recoil_smoothness', 'quantum_fuelrequirement']) {
    assert.equal(blueprintEffectDirection(key), 'lower');
    assert.equal(blueprintEffectTone(key, 20), 'negative');
    assert.equal(blueprintEffectTone(key, -20), 'positive');
  }
});

test('较高的修正值有利时使用相反颜色', () => {
  for (const key of ['health_maxhealth', 'weapon_damage', 'shield_maxhealth', 'quantum_speed']) {
    assert.equal(blueprintEffectTone(key, 7.5), 'positive');
    assert.equal(blueprintEffectTone(key, -7.5), 'negative');
  }
});

test('未确认方向和零修正保持中性色', () => {
  for (const key of ['armor_temperaturemin', 'radar_minaimassistdistance', 'itemresource_powergeneration', 'new_property']) {
    assert.equal(blueprintEffectTone(key, 20), 'neutral');
    assert.equal(blueprintEffectTone(key, -20), 'neutral');
  }
  assert.equal(blueprintEffectTone('weapon_damage', 0), 'neutral');
  assert.equal(blueprintEffectTone('weapon_damage', NaN), 'neutral');
});
