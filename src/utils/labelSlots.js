// One-based positions. Explicit selection is limited to a single physical sheet.
export function labelSlots({ count, startSlot, slots }, capacity) {
  if (!Number.isInteger(capacity) || capacity < 1) throw new RangeError('Invalid sheet');
  if (slots != null) {
    if (!Array.isArray(slots) || !slots.length || new Set(slots).size !== slots.length ||
        slots.some(n => !Number.isInteger(n) || n < 1 || n > capacity)) {
      throw new RangeError('Select unique labels on this sheet');
    }
    return [...slots].sort((a, b) => a - b);
  }
  const first = Math.max(1, Math.trunc(Number(startSlot) || 1));
  return Array.from({ length: Math.min(100, Math.max(1, Number(count) || 1)) }, (_, i) => first + i);
}
