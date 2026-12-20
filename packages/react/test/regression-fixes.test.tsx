// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
	Button,
	Combobox,
	Dialog,
	DialogContent,
	HoverCard,
	HoverCardContent,
	HoverCardTrigger,
	MessageScrollerContent,
	MessageScrollerProvider,
	MessageScrollerViewport,
	RadioGroup,
	RadioGroupItem,
	ToggleGroup,
	ToggleGroupItem,
	Tooltip,
	TooltipContent,
	TooltipProvider,
	TooltipTrigger,
} from '../src';
import { useCopyToClipboard, useLocalStorage } from '../src/hooks';

const roots: Array<ReturnType<typeof createRoot>> = [];
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(() => {
	for (const root of roots.splice(0)) act(() => root.unmount());
	document.body.innerHTML = '';
	document.body.style.overflow = '';
	window.localStorage.clear();
	vi.useRealTimers();
	vi.restoreAllMocks();
});

function mount(node: React.ReactNode) {
	const container = document.createElement('div');
	document.body.appendChild(container);
	const root = createRoot(container);
	roots.push(root);
	act(() => root.render(node));
	return { container, root };
}

describe('React layout, style, and logic regression fixes', () => {
	it('renders an arc spinner path with aria-hidden on loading Button', () => {
		const { container } = mount(<Button loading>Saving</Button>);
		const svg = container.querySelector('button svg');
		expect(svg?.getAttribute('aria-hidden')).toBe('true');
		expect(svg?.querySelector('path')).not.toBeNull();
		expect(svg?.querySelector('circle')).toBeNull();
	});

	it('propagates orientation, disabled, and composed onClick in ToggleGroup', () => {
		const onItemClick = vi.fn();
		const onValueChange = vi.fn();
		const { container } = mount(
			<ToggleGroup type="single" orientation="vertical" disabled onValueChange={onValueChange}>
				<ToggleGroupItem value="a" onClick={onItemClick}>
					A
				</ToggleGroupItem>
			</ToggleGroup>,
		);
		const group = container.querySelector('[role="group"]')!;
		const button = container.querySelector('button')!;
		expect(group.getAttribute('data-orientation')).toBe('vertical');
		expect(group.getAttribute('aria-disabled')).toBe('true');
		expect(button.disabled).toBe(true);
		act(() => button.click());
		expect(onValueChange).not.toHaveBeenCalled();
	});

	it('generates distinct fallback radio names for separate RadioGroups without explicit name', () => {
		const { container } = mount(
			<div>
				<RadioGroup defaultValue="a">
					<RadioGroupItem value="a">A</RadioGroupItem>
					<RadioGroupItem value="b">B</RadioGroupItem>
				</RadioGroup>
				<RadioGroup defaultValue="x">
					<RadioGroupItem value="x">X</RadioGroupItem>
				</RadioGroup>
			</div>,
		);
		const inputs = Array.from(container.querySelectorAll<HTMLInputElement>('input[type="radio"]'));
		expect(inputs).toHaveLength(3);
		expect(inputs[0].name).toBeTruthy();
		expect(inputs[0].name).toBe(inputs[1].name);
		expect(inputs[2].name).toBeTruthy();
		expect(inputs[2].name).not.toBe(inputs[0].name);
	});

	it('allows typing space in Combobox search and closes on Escape when filtered list is empty', () => {
		const onChange = vi.fn();
		const { container } = mount(
			<Combobox
				items={[
					{ value: 'new-york', label: 'New York' },
					{ value: 'san-fran', label: 'San Francisco' },
				]}
				onChange={onChange}
			/>,
		);
		const trigger = container.querySelector<HTMLButtonElement>('button')!;
		act(() => trigger.click());

		const input = document.body.querySelector<HTMLInputElement>('input')!;
		expect(input).not.toBeNull();
		const spaceEvent = new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true });
		act(() => {
			input.dispatchEvent(spaceEvent);
		});
		expect(spaceEvent.defaultPrevented).toBe(false);
		expect(onChange).not.toHaveBeenCalled();

		// Filter down to empty, then press Escape and verify popup closes & focus restores
		const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
		act(() => {
			setter.call(input, 'zzzzz');
			input.dispatchEvent(new Event('input', { bubbles: true }));
		});
		act(() => {
			input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
		});
		expect(trigger.getAttribute('aria-expanded')).toBe('false');
		expect(document.activeElement).toBe(trigger);
	});

	it('keeps HoverCard and Tooltip open when pointer moves from trigger to content', () => {
		vi.useFakeTimers();
		const { container } = mount(
			<div>
				<HoverCard openDelay={0} closeDelay={100}>
					<HoverCardTrigger>Hover me</HoverCardTrigger>
					<HoverCardContent data-testid="card-content">Card body</HoverCardContent>
				</HoverCard>
				<TooltipProvider delayDuration={0}>
					<Tooltip>
						<TooltipTrigger>Tip trigger</TooltipTrigger>
						<TooltipContent>Tip body</TooltipContent>
					</Tooltip>
				</TooltipProvider>
			</div>,
		);
		const buttons = container.querySelectorAll('button');
		const cardTrigger = buttons[0];
		const tipTrigger = buttons[1];

		act(() => {
			cardTrigger.dispatchEvent(new MouseEvent('pointerover', { bubbles: true }));
			vi.advanceTimersByTime(10);
		});
		const cardContent = document.body.querySelector('[data-testid="card-content"]')!;
		expect(cardContent.getAttribute('data-state')).toBe('open');
		expect(cardContent.textContent).toContain('Card body');

		act(() => {
			cardTrigger.dispatchEvent(new MouseEvent('pointerout', { bubbles: true }));
			vi.advanceTimersByTime(50);
			cardContent.dispatchEvent(new MouseEvent('pointerover', { bubbles: true }));
			vi.advanceTimersByTime(200);
		});
		expect(cardContent.getAttribute('data-state')).toBe('open');

		act(() => {
			tipTrigger.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
			vi.advanceTimersByTime(10);
		});
		const tipContent = document.body.querySelector('[role="tooltip"]')!;
		expect(tipContent.getAttribute('data-state')).toBe('open');
		act(() => {
			tipTrigger.dispatchEvent(new MouseEvent('mouseout', { bubbles: true }));
			tipContent.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
			vi.advanceTimersByTime(200);
		});
		expect(tipContent.getAttribute('data-state')).toBe('open');
	});

	it('auto-scrolls MessageScroller to bottom when content grows while pinned to end', () => {
		let resizeCallback: (() => void) | undefined;
		class MockResizeObserver {
			constructor(cb: ResizeObserverCallback) {
				resizeCallback = () => cb([], this as unknown as ResizeObserver);
			}
			observe() {}
			disconnect() {}
			unobserve() {}
		}
		vi.stubGlobal('ResizeObserver', MockResizeObserver);

		const { container } = mount(
			<MessageScrollerProvider>
				<MessageScrollerViewport>
					<MessageScrollerContent>Hello</MessageScrollerContent>
				</MessageScrollerViewport>
			</MessageScrollerProvider>,
		);

		const viewport = container.querySelector('[data-slot="message-scroller-viewport"]') as HTMLDivElement;
		let scrollTop = 400;
		let scrollHeight = 500;
		Object.defineProperty(viewport, 'clientHeight', { configurable: true, get: () => 100 });
		Object.defineProperty(viewport, 'scrollHeight', { configurable: true, get: () => scrollHeight });
		Object.defineProperty(viewport, 'scrollTop', {
			configurable: true,
			get: () => scrollTop,
			set: (v: number) => {
				scrollTop = v;
			},
		});
		viewport.scrollTo = vi.fn(({ top }: ScrollToOptions = {}) => {
			if (typeof top === 'number') scrollTop = top;
		}) as unknown as typeof viewport.scrollTo;

		act(() => {
			viewport.dispatchEvent(new Event('scroll'));
		});

		scrollHeight = 900;
		act(() => {
			resizeCallback?.();
		});
		expect(scrollTop).toBe(900);
	});

	it('ref-counts body scroll lock across nested Dialogs and restores original overflow', () => {
		document.body.style.overflow = 'auto';
		function NestedDialogs({ openA, openB }: { openA: boolean; openB: boolean }) {
			return (
				<>
					<Dialog open={openA}>
						<DialogContent>Dialog A</DialogContent>
					</Dialog>
					<Dialog open={openB}>
						<DialogContent>Dialog B</DialogContent>
					</Dialog>
				</>
			);
		}
		const { root } = mount(<NestedDialogs openA={true} openB={false} />);
		expect(document.body.style.overflow).toBe('hidden');

		act(() => root.render(<NestedDialogs openA={true} openB={true} />));
		expect(document.body.style.overflow).toBe('hidden');

		act(() => root.render(<NestedDialogs openA={false} openB={true} />));
		expect(document.body.style.overflow).toBe('hidden');

		act(() => root.render(<NestedDialogs openA={false} openB={false} />));
		expect(document.body.style.overflow).toBe('auto');
	});

	it('cancels previous timer in useCopyToClipboard on rapid copies', async () => {
		vi.useFakeTimers();
		const writeText = vi.fn().mockResolvedValue(undefined);
		Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });

		let copyFn!: (text: string) => Promise<boolean>;
		let state!: { copied: boolean; error: Error | null };
		function Harness() {
			const [copy, copyState] = useCopyToClipboard({ timeout: 100 });
			copyFn = copy;
			state = copyState;
			return null;
		}
		mount(<Harness />);

		await act(async () => {
			await copyFn('first');
		});
		expect(state.copied).toBe(true);

		act(() => {
			vi.advanceTimersByTime(70);
		});
		await act(async () => {
			await copyFn('second');
		});
		act(() => {
			vi.advanceTimersByTime(50);
		});
		expect(state.copied).toBe(true);

		act(() => {
			vi.advanceTimersByTime(60);
		});
		expect(state.copied).toBe(false);
	});

	it('supports chained functional updates and undefined removal in useLocalStorage', () => {
		let setVal!: (v: number | undefined | ((prev: number | undefined) => number | undefined)) => void;
		let current: number | undefined;
		function Harness() {
			const [val, update] = useLocalStorage<number | undefined>('counter', 0);
			current = val;
			setVal = update;
			return null;
		}
		mount(<Harness />);

		act(() => {
			setVal((prev) => (prev ?? 0) + 1);
			setVal((prev) => (prev ?? 0) + 1);
		});
		expect(current).toBe(2);
		expect(window.localStorage.getItem('counter')).toBe('2');

		act(() => {
			setVal(undefined);
		});
		expect(current).toBeUndefined();
		expect(window.localStorage.getItem('counter')).toBeNull();
	});
});
