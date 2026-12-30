import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';

test('已跟踪文本不包含内部资产处理术语', () => {
  const restrictedToken = String.fromCodePoint(0x89e3, 0x5305);
  const result = spawnSync('git', ['grep', '-I', '-n', restrictedToken, '--', '.'], {
    encoding: 'utf8',
  });

  assert.equal(result.error, undefined, result.error?.message);
  assert.equal(result.status, 1, `发现需要清理的界面或维护文案。\n${result.stdout}`);
});
