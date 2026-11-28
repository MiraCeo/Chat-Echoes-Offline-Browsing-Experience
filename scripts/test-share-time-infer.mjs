import assert from 'node:assert/strict';
import { inferTimeFromHeader } from './share-time-infer.mjs';

const iso = value => new Date(value).toISOString();

// 抓取时刻：2026-11-28T03:33Z = 北京时间 11:33（周六）
const captured = '2026-11-28T03:33:00.000Z';
const beijing = value => new Date(new Date(value).getTime() + 8 * 3600000).toISOString().slice(0, 16);

// 今天
{
  const result = inferTimeFromHeader('今天 12:12', captured);
  assert.equal(result.basis, 'today');
  assert.equal(beijing(result.at), '2026-11-28T12:12');
}

// 昨天
{
  const result = inferTimeFromHeader('昨天 20:58', captured);
  assert.equal(result.basis, 'yesterday');
  assert.equal(beijing(result.at), '2026-11-27T20:58');
}

// 前天
{
  const result = inferTimeFromHeader('前天 09:03', captured);
  assert.equal(result.basis, 'day-before-yesterday');
  assert.equal(beijing(result.at), '2026-11-26T09:03');
}

// 星期几：周五 16:30 → 2026-11-27（周五）
{
  const result = inferTimeFromHeader('周五 16:30', captured);
  assert.equal(result.basis, 'weekday');
  assert.equal(beijing(result.at), '2026-11-27T16:30');
  assert.equal(new Date(result.at).getUTCDay(), 5, '推出来必须是周五');
}

// 星期几：星期日 22:54，抓取于 2026-11-20T15:33Z（周五 23:33 北京时间）→ 2026-11-15
{
  const result = inferTimeFromHeader('星期日 22:54', '2026-11-20T15:33:00.000Z');
  assert.equal(beijing(result.at), '2026-11-15T22:54');
  assert.equal(new Date(result.at).getUTCDay(), 0, '推出来必须是周日');
}

// M月D日
{
  const result = inferTimeFromHeader('10月29日周四 17:14', captured);
  assert.equal(result.basis, 'month-day');
  assert.equal(beijing(result.at), '2026-10-29T17:14');
}

// 只有时:分 → 抓取当天
{
  const result = inferTimeFromHeader('11:09', captured);
  assert.equal(result.basis, 'clock-only');
  assert.equal(beijing(result.at), '2026-11-28T11:09');
}

// 无法解析 / 缺输入
assert.equal(inferTimeFromHeader('刚刚', captured), null);
assert.equal(inferTimeFromHeader(null, captured), null);
assert.equal(inferTimeFromHeader('周五 16:30', null), null);
assert.equal(inferTimeFromHeader('周五 99:99', captured), null);

console.log('PASS share time inference: today/yesterday/前day, weekday, month-day, clock-only and rejections');
