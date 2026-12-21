import test from 'node:test';
import assert from 'node:assert/strict';
import { labelSlots } from '../src/utils/labelSlots.js';

test('scattered labels preserve gaps and ignore sequential count', () => {
  assert.deepEqual(labelSlots({ slots: [24, 1, 7], count: 9 }, 24), [1, 7, 24]);
});
test('consecutive mode wraps to next sheet', () => {
  assert.deepEqual(labelSlots({ startSlot: 23, count: 4 }, 24), [23, 24, 25, 26]);
});
test('reject empty, duplicate, fractional and unavailable slots', () => {
  for (const slots of [[], [7, 7], [0], [25], [1.2]]) assert.throws(() => labelSlots({ slots }, 24), RangeError);
});
