import { test, expect } from '@playwright/test';
import { parseRM, sumLineItems } from '../utils/money';
import { parse12h, isoDate } from '../utils/time';

test.describe('helpers', () => {
  // SKIPPED BY REQUEST — money handling. utils/money.ts is retained but unused
  // while the authenticated funnel specs are skipped.
  test.skip('parseRM extracts amounts from UI text', () => {
    expect(parseRM('Total RM 24.00')).toBe(24);
    expect(parseRM('RM18')).toBe(18);
    expect(parseRM('RM 1,234.50')).toBe(1234.5);
    expect(() => parseRM('no price here')).toThrow();
  });

  test.skip('sumLineItems totals without float drift', () => {
    expect(sumLineItems([{ qty: 3, unit: 10.1 }])).toBe(30.3);
    expect(sumLineItems([{ qty: 2, unit: 18 }, { qty: 1, unit: 12.5 }])).toBe(48.5);
  });

  test('parse12h handles GSC 12-hour showtime labels', () => {
    expect(parse12h('10:00AM')).toBe(600);
    expect(parse12h('12:30PM')).toBe(750);
    expect(parse12h('12:00AM')).toBe(0);
    expect(parse12h('11:45PM')).toBe(1425);
    expect(parse12h('ATMOS GETHA')).toBeNull();
  });

  test('isoDate matches GSC date-button id format', () => {
    expect(isoDate(0)).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(isoDate(1) > isoDate(0)).toBe(true);
  });
});
