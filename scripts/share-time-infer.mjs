/**
 * 从分享页顶部的相对时间反推时间戳。
 *
 * 2026-11 起的新分享页（conversationSourceProtocol=2）完全不带时间戳：会话没有
 * create_time，消息也没有。页面顶部只显示一个相对时间，形如：
 *
 *   今天 12:12 / 昨天 20:58 / 前天 09:03 / 周五 16:30 / 星期日 22:54 / 10月29日周四 17:14
 *
 * 配合抓取时间（captured_at）可以推出一个大致时刻。这是推断，不是事实——
 * 调用方必须把结果标成 inferred。
 */

const WEEKDAYS = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 日: 0, 天: 0 };
const DAY_MS = 86400000;

/**
 * @param {string} headerTime 页面顶部文本，如「周五 16:30」
 * @param {string} capturedAt 抓取时间（ISO）
 * @param {number} offsetMinutes 页面时间相对 UTC 的偏移，默认 +480（UTC+8）
 * @returns {{ at: string, header: string, basis: string } | null}
 */
export function inferTimeFromHeader(headerTime, capturedAt, offsetMinutes = 480) {
  if (typeof headerTime !== 'string' || typeof capturedAt !== 'string') return null;
  const clock = headerTime.match(/(\d{1,2}):(\d{2})/);
  if (!clock) return null;

  const captured = new Date(capturedAt);
  if (Number.isNaN(captured.getTime())) return null;

  const hour = Number(clock[1]);
  const minute = Number(clock[2]);
  if (hour > 23 || minute > 59) return null;

  // 把抓取时刻换到页面所在时区，取当天 00:00，再补上页面显示的时:分。
  const local = new Date(captured.getTime() + offsetMinutes * 60000);
  const midnight = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) - offsetMinutes * 60000;
  const atClock = midnight + hour * 3600000 + minute * 60000;

  const day = (offset, basis) => ({ at: new Date(atClock - offset * DAY_MS).toISOString(), header: headerTime, basis });

  if (headerTime.includes('今天')) return day(0, 'today');
  if (headerTime.includes('昨天')) return day(1, 'yesterday');
  if (headerTime.includes('前天')) return day(2, 'day-before-yesterday');

  const monthDay = headerTime.match(/(\d{1,2})月(\d{1,2})日/);
  if (monthDay) {
    const month = Number(monthDay[1]);
    const date = Number(monthDay[2]);
    if (month < 1 || month > 12 || date < 1 || date > 31) return null;
    let candidate = Date.UTC(local.getUTCFullYear(), month - 1, date) - offsetMinutes * 60000 + hour * 3600000 + minute * 60000;
    // 页面只会显示已经发生的日期；跨年时回退一年。
    if (candidate > captured.getTime() + DAY_MS) {
      candidate = Date.UTC(local.getUTCFullYear() - 1, month - 1, date) - offsetMinutes * 60000 + hour * 3600000 + minute * 60000;
    }
    return { at: new Date(candidate).toISOString(), header: headerTime, basis: 'month-day' };
  }

  const weekday = headerTime.match(/(?:星期|周)([一二三四五六日天])/);
  if (weekday) {
    const target = WEEKDAYS[weekday[1]];
    if (target === undefined) return null;
    // 页面上的星期几一定是当天或更早，从今天往回找最近的那个。
    for (let back = 0; back <= 7; back += 1) {
      const candidate = atClock - back * DAY_MS;
      if (new Date(candidate + offsetMinutes * 60000).getUTCDay() === target) {
        return { at: new Date(candidate).toISOString(), header: headerTime, basis: 'weekday' };
      }
    }
    return null;
  }

  // 只有时:分，按抓取当天算。
  return day(0, 'clock-only');
}
