import { describe, expect, it } from 'vitest';
import {
	computeResizableSizes,
	deepMerge,
	filterCommandItems,
	formatBytes,
	getContextMenuNextIndex,
	getDropdownMenuNextIndex,
	getMenubarNextIndex,
	getNavigationMenuNextIndex,
	getSelectNextIndex,
	isDateBetween,
	isDateInRange,
	selectCalendarDay,
} from '../src';

describe('Core logic regression fixes', () => {
	it('normalizes time-of-day in calendar range comparisons and selection', () => {
		const startNoon = new Date(2024, 5, 10, 12, 30, 0);
		const endMorning = new Date(2024, 5, 12, 8, 0, 0);
		const targetEarly = new Date(2024, 5, 10, 6, 0, 0);
		const targetLate = new Date(2024, 5, 12, 23, 59, 0);

		expect(isDateBetween(targetEarly, startNoon, endMorning)).toBe(true);
		expect(isDateBetween(targetLate, startNoon, endMorning)).toBe(true);
		expect(isDateInRange(targetEarly, { from: startNoon, to: endMorning })).toBe(true);

		const sameDayEarlier = selectCalendarDay('range', { from: startNoon }, targetEarly) as { from?: Date; to?: Date };
		expect(sameDayEarlier.from?.getDate()).toBe(10);
		expect(sameDayEarlier.to?.getDate()).toBe(10);

		const earlierDay = selectCalendarDay('range', { from: startNoon }, new Date(2024, 5, 8, 22, 0, 0)) as { from?: Date; to?: Date };
		expect(earlierDay.from?.getDate()).toBe(8);
		expect(earlierDay.to).toBeUndefined();
	});

	it('matches item.label in filterCommandItems default filter', () => {
		const items = [
			{ value: 'cmd-1', label: 'Open Workspace Settings' },
			{ value: 'cmd-2', label: 'Toggle Theme' },
		];
		const filtered = filterCommandItems(items, 'settings');
		expect(filtered).toHaveLength(1);
		expect(filtered[0]?.value).toBe('cmd-1');
	});

	it('resolves initial navigation index cleanly when currentIndex is -1', () => {
		expect(getSelectNextIndex(-1, 3, 1)).toBe(0);
		expect(getSelectNextIndex(-1, 3, -1)).toBe(2);
		expect(getDropdownMenuNextIndex(-1, 4, 1)).toBe(0);
		expect(getDropdownMenuNextIndex(-1, 4, -1)).toBe(3);
		expect(getContextMenuNextIndex(-1, 4, 1)).toBe(0);
		expect(getContextMenuNextIndex(-1, 4, -1)).toBe(3);
		expect(getMenubarNextIndex(-1, 5, 1)).toBe(0);
		expect(getMenubarNextIndex(-1, 5, -1)).toBe(4);
		expect(getNavigationMenuNextIndex(-1, 3, 1)).toBe(0);
		expect(getNavigationMenuNextIndex(-1, 3, -1)).toBe(2);
	});

	it('clamps computeResizableSizes safely when pair sum is smaller than 2 * min', () => {
		const next = computeResizableSizes([10, 10, 80], 0, 5, 15);
		expect(next[0] + next[1]).toBeCloseTo(20, 5);
		expect(next[0]).toBeGreaterThanOrEqual(0);
		expect(next[1]).toBeGreaterThanOrEqual(0);
	});

	it('preserves built-in object instances and blocks prototype pollution in deepMerge', () => {
		const date = new Date('2025-01-02T00:00:00.000Z');
		const pattern = /tile-ui/i;
		const merged = deepMerge({ when: new Date('2020-01-01T00:00:00.000Z'), pattern: /old/ }, { when: date, pattern });
		expect(merged.when).toBeInstanceOf(Date);
		expect(merged.when.toISOString()).toBe('2025-01-02T00:00:00.000Z');
		expect(merged.pattern).toBeInstanceOf(RegExp);

		const malicious = JSON.parse('{"__proto__":{"polluted":"yes"}}') as Record<string, unknown>;
		const target: Record<string, unknown> = { safe: true };
		deepMerge(target, malicious);
		expect(({} as Record<string, unknown>).polluted).toBeUndefined();
	});

	it('handles invalid, negative, and huge values safely in formatBytes', () => {
		expect(formatBytes(0)).toBe('0 Bytes');
		expect(formatBytes(-512)).toBe('0 Bytes');
		expect(formatBytes(Number.NaN)).toBe('0 Bytes');
		expect(formatBytes(Number.POSITIVE_INFINITY)).toBe('0 Bytes');
		expect(formatBytes(1536, -2)).toBe('2 KB');
		const huge = formatBytes(1024 ** 7);
		expect(huge).toContain('TB');
		expect(huge).not.toContain('undefined');
	});
});
