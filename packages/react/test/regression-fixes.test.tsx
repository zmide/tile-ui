// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogOverlay,
	AlertDialogTitle,
	AlertDialogTrigger,
	Attachment,
	AttachmentContent,
	AttachmentMedia,
	AttachmentTitle,
	Avatar,
	AvatarFallback,
	AvatarImage,
	Breadcrumb,
	BreadcrumbItem,
	BreadcrumbLink,
	BreadcrumbList,
	BreadcrumbPage,
	BreadcrumbSeparator,
	Button,
	Calendar,
	Combobox,
	Command,
	CommandGroup,
	CommandInput,
	CommandItem,
	CommandList,
	ContextMenu,
	ContextMenuContent,
	ContextMenuItem,
	ContextMenuTrigger,
	Dialog,
	DialogContent,
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
	HoverCard,
	HoverCardContent,
	HoverCardTrigger,
	InputOTP,
	InputOTPGroup,
	InputOTPSlot,
	Menubar,
	MenubarContent,
	MenubarItem,
	MenubarMenu,
	MenubarTrigger,
	MessageScrollerButton,
	MessageScrollerContent,
	MessageScrollerProvider,
	MessageScrollerViewport,
	NavigationMenu,
	NavigationMenuContent,
	NavigationMenuItem,
	NavigationMenuList,
	NavigationMenuTrigger,
	RadioGroup,
	RadioGroupItem,
	ResizableHandle,
	ResizablePanel,
	ResizablePanelGroup,
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
	Slider,
	SliderRange,
	SliderThumb,
	SliderTrack,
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

	it('initializes InputOTP inactive, resets active slot on blur, and preserves digits on disallowed input', () => {
		const onChange = vi.fn();
		const { container } = mount(
			<div>
				<InputOTP maxLength={4} mode="numeric" defaultValue="1234" onChange={onChange}>
					<InputOTPGroup>
						<InputOTPSlot index={0} />
						<InputOTPSlot index={1} />
						<InputOTPSlot index={2} />
						<InputOTPSlot index={3} />
					</InputOTPGroup>
				</InputOTP>
				<button type="button" id="outside-btn">
					Outside
				</button>
			</div>,
		);

		const slots = Array.from(container.querySelectorAll<HTMLDivElement>('[data-slot="input-otp-slot"]'));
		const inputs = Array.from(container.querySelectorAll<HTMLInputElement>('input'));
		const outsideBtn = container.querySelector<HTMLButtonElement>('#outside-btn')!;

		expect(slots.map((slot) => slot.getAttribute('data-active'))).toEqual(['false', 'false', 'false', 'false']);

		act(() => inputs[0].focus());
		expect(slots[0].getAttribute('data-active')).toBe('true');

		const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
		act(() => {
			setter.call(inputs[0], 'a');
			inputs[0].dispatchEvent(new Event('input', { bubbles: true }));
		});
		expect(onChange).not.toHaveBeenCalled();
		expect(inputs.map((input) => input.value)).toEqual(['1', '2', '3', '4']);

		act(() => {
			setter.call(inputs[0], '');
			inputs[0].dispatchEvent(new Event('input', { bubbles: true }));
		});
		expect(onChange).toHaveBeenCalledWith('234');

		act(() => outsideBtn.focus());
		expect(slots.map((slot) => slot.getAttribute('data-active'))).toEqual(['false', 'false', 'false', 'false']);
	});

	it('supports Slider PageUp/PageDown, horizontal ArrowUp/ArrowDown, vertical bottom-up orientation, and pointer fallback', () => {
		const onHChange = vi.fn();
		const { container: hContainer } = mount(
			<Slider defaultValue={20} min={0} max={100} step={2} onValueChange={onHChange}>
				<SliderTrack>
					<SliderRange />
				</SliderTrack>
				<SliderThumb />
			</Slider>,
		);
		const hThumb = hContainer.querySelector<HTMLElement>('[role="slider"]')!;
		act(() => {
			hThumb.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true, cancelable: true }));
		});
		expect(hThumb.getAttribute('aria-valuenow')).toBe('22');
		act(() => {
			hThumb.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
		});
		expect(hThumb.getAttribute('aria-valuenow')).toBe('20');
		act(() => {
			hThumb.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageUp', bubbles: true, cancelable: true }));
		});
		expect(hThumb.getAttribute('aria-valuenow')).toBe('40');
		act(() => {
			hThumb.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageDown', bubbles: true, cancelable: true }));
		});
		expect(hThumb.getAttribute('aria-valuenow')).toBe('20');

		const { container: vContainer } = mount(
			<Slider orientation="vertical" defaultValue={25} min={0} max={100}>
				<SliderTrack>
					<SliderRange />
				</SliderTrack>
				<SliderThumb />
			</Slider>,
		);
		const vRoot = vContainer.firstElementChild as HTMLDivElement;
		const vRange = vContainer.querySelector('[data-orientation="vertical"] > div > div') as HTMLDivElement;
		const vThumb = vContainer.querySelector<HTMLElement>('[role="slider"]')!;
		expect(vRange.style.top).toBe('auto');
		expect(vRange.style.bottom).toBe('0px');
		expect(vRange.style.height).toBe('25%');
		expect(vThumb.style.top).toBe('75%');

		vi.spyOn(vRoot, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 100, 20, 200));
		Object.defineProperty(vRoot, 'setPointerCapture', {
			configurable: true,
			value: () => {
				throw new Error('unsupported');
			},
		});
		act(() => {
			vRoot.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientY: 150 }));
		});
		expect(vThumb.getAttribute('aria-valuenow')).toBe('75');
		act(() => {
			document.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientY: 120 }));
		});
		expect(vThumb.getAttribute('aria-valuenow')).toBe('90');
		act(() => {
			document.dispatchEvent(new MouseEvent('pointerup', { bubbles: true, clientY: 120 }));
		});
		act(() => {
			document.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientY: 280 }));
		});
		expect(vThumb.getAttribute('aria-valuenow')).toBe('90');
	});

	it('manages roving tabIndex and orientation-aware keyboard navigation in ToggleGroup', () => {
		const { container } = mount(
			<ToggleGroup type="single" defaultValue="b" orientation="horizontal">
				<ToggleGroupItem value="a">A</ToggleGroupItem>
				<ToggleGroupItem value="b">B</ToggleGroupItem>
				<ToggleGroupItem value="c" disabled>
					C
				</ToggleGroupItem>
				<ToggleGroupItem value="d">D</ToggleGroupItem>
			</ToggleGroup>,
		);
		const buttons = Array.from(container.querySelectorAll<HTMLButtonElement>('button'));
		expect(buttons.map((b) => b.tabIndex)).toEqual([-1, 0, -1, -1]);

		act(() => buttons[1].focus());
		act(() => {
			buttons[1].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
		});
		expect(document.activeElement).toBe(buttons[3]);
		expect(buttons.map((b) => b.tabIndex)).toEqual([-1, -1, -1, 0]);

		act(() => {
			buttons[3].dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true, cancelable: true }));
		});
		expect(document.activeElement).toBe(buttons[0]);
		expect(buttons.map((b) => b.tabIndex)).toEqual([0, -1, -1, -1]);
	});

	it('hides broken or loading AvatarImage so AvatarFallback stays visible and unhides on load', () => {
		const { container } = mount(
			<Avatar>
				<AvatarImage src="https://example.com/broken.png" alt="User" />
				<AvatarFallback>TU</AvatarFallback>
			</Avatar>,
		);
		const img = container.querySelector<HTMLImageElement>('img')!;
		expect(img.hidden).toBe(true);
		expect(container.textContent).toContain('TU');

		act(() => {
			img.dispatchEvent(new Event('error'));
		});
		expect(img.hidden).toBe(true);
		expect(container.textContent).toContain('TU');

		act(() => {
			img.dispatchEvent(new Event('load'));
		});
		expect(img.hidden).toBe(false);
		expect(container.textContent).not.toContain('TU');
	});

	it('does not dismiss AlertDialog on overlay click while preserving custom overlay onClick', () => {
		const onOverlayClick = vi.fn();
		const { container } = mount(
			<AlertDialog defaultOpen>
				<AlertDialogTrigger>Open</AlertDialogTrigger>
				<AlertDialogOverlay data-testid="custom-overlay" onClick={onOverlayClick} />
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Delete item?</AlertDialogTitle>
						<AlertDialogDescription>This action cannot be undone.</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>Cancel</AlertDialogCancel>
						<AlertDialogAction>Delete</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>,
		);

		const dialog = document.body.querySelector('[role="alertdialog"]')!;
		const portalOverlay = dialog.previousElementSibling as HTMLDivElement;
		const customOverlay = container.querySelector<HTMLDivElement>('[data-testid="custom-overlay"]')!;

		act(() => portalOverlay.click());
		expect(document.body.querySelector('[role="alertdialog"]')).not.toBeNull();

		act(() => customOverlay.click());
		expect(onOverlayClick).toHaveBeenCalledTimes(1);
		expect(document.body.querySelector('[role="alertdialog"]')).not.toBeNull();
	});

	it('highlights SelectItem on hover, sets aria-disabled, and restores focus to SelectTrigger on Enter', () => {
		const onValueChange = vi.fn();
		const { container } = mount(
			<Select onValueChange={onValueChange}>
				<SelectTrigger>
					<SelectValue placeholder="Pick fruit" />
				</SelectTrigger>
				<SelectContent>
					<SelectItem value="apple">Apple</SelectItem>
					<SelectItem value="banana">Banana</SelectItem>
					<SelectItem value="cherry" disabled>
						Cherry
					</SelectItem>
				</SelectContent>
			</Select>,
		);

		const trigger = container.querySelector<HTMLButtonElement>('[role="combobox"]')!;
		act(() => trigger.click());

		const options = Array.from(document.body.querySelectorAll<HTMLDivElement>('[role="option"]'));
		expect(options[2].getAttribute('aria-disabled')).toBe('true');

		act(() => {
			options[1].dispatchEvent(new MouseEvent('pointermove', { bubbles: true }));
		});
		expect(options[1].getAttribute('data-highlighted')).toBe('true');
		expect(options[0].getAttribute('data-highlighted')).toBeNull();

		act(() => {
			options[2].dispatchEvent(new MouseEvent('pointermove', { bubbles: true }));
		});
		expect(options[2].getAttribute('data-highlighted')).toBeNull();
		expect(options[1].getAttribute('data-highlighted')).toBe('true');

		const listbox = document.body.querySelector<HTMLDivElement>('[role="listbox"]')!;
		act(() => {
			listbox.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
		});
		expect(onValueChange).toHaveBeenCalledWith('banana');
		expect(trigger.getAttribute('aria-expanded')).toBe('false');
		expect(document.activeElement).toBe(trigger);
	});

	it('separates Combobox search input from listbox, sets disabled trigger, and restores focus on selection', () => {
		const { container: disabledContainer } = mount(<Combobox items={[{ value: 'a', label: 'A' }]} disabled />);
		expect(disabledContainer.querySelector<HTMLButtonElement>('button')!.disabled).toBe(true);

		const { container } = mount(
			<Combobox
				items={[
					{ value: 'alpha', label: 'Alpha' },
					{ value: 'beta', label: 'Beta' },
				]}
			/>,
		);
		const trigger = container.querySelector<HTMLButtonElement>('button')!;
		act(() => trigger.click());

		const searchInput = document.body.querySelector<HTMLInputElement>('input[role="combobox"]')!;
		const listbox = document.body.querySelector<HTMLDivElement>('[role="listbox"]')!;
		expect(listbox).not.toBeNull();
		expect(listbox.contains(searchInput)).toBe(false);
		expect(searchInput.getAttribute('aria-controls')).toBe(listbox.id);

		const secondOption = listbox.querySelectorAll<HTMLDivElement>('[role="option"]')[1];
		act(() => secondOption.click());
		expect(trigger.getAttribute('aria-expanded')).toBe('false');
		expect(document.activeElement).toBe(trigger);
	});

	it('highlights DropdownMenu and ContextMenu items on hover and restores DropdownMenu trigger focus on Enter', () => {
		const onSelect = vi.fn();
		const { container } = mount(
			<DropdownMenu>
				<DropdownMenuTrigger>Actions</DropdownMenuTrigger>
				<DropdownMenuContent>
					<DropdownMenuItem onSelect={() => onSelect('edit')}>Edit</DropdownMenuItem>
					<DropdownMenuItem onSelect={() => onSelect('delete')}>Delete</DropdownMenuItem>
				</DropdownMenuContent>
			</DropdownMenu>,
		);

		const trigger = container.querySelector<HTMLButtonElement>('button')!;
		act(() => trigger.click());

		const menu = document.body.querySelector<HTMLDivElement>('[role="menu"]')!;
		const items = Array.from(menu.querySelectorAll<HTMLDivElement>('[role="menuitem"]'));
		expect(items[0].getAttribute('data-highlighted')).toBe('true');

		act(() => {
			items[1].dispatchEvent(new MouseEvent('pointermove', { bubbles: true }));
		});
		expect(items[1].getAttribute('data-highlighted')).toBe('true');
		expect(items[0].getAttribute('data-highlighted')).toBeNull();

		act(() => {
			menu.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
		});
		expect(onSelect).toHaveBeenCalledWith('delete');
		expect(document.activeElement).toBe(trigger);

		const { container: cmContainer } = mount(
			<ContextMenu>
				<ContextMenuTrigger>Target</ContextMenuTrigger>
				<ContextMenuContent>
					<ContextMenuItem>Copy</ContextMenuItem>
					<ContextMenuItem>Paste</ContextMenuItem>
				</ContextMenuContent>
			</ContextMenu>,
		);
		const cmTrigger = cmContainer.querySelector<HTMLButtonElement>('button')!;
		act(() => {
			cmTrigger.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 10, clientY: 10 }));
		});
		const cmItems = Array.from(document.body.querySelectorAll<HTMLDivElement>('[role="menuitem"]'));
		act(() => {
			cmItems[1].dispatchEvent(new MouseEvent('pointermove', { bubbles: true }));
		});
		expect(cmItems[1].getAttribute('data-highlighted')).toBe('true');
		expect(cmItems[0].getAttribute('data-highlighted')).toBeNull();
	});

	it('exposes Menubar ARIA roles, switches menus on ArrowRight, highlights on hover, and restores focus on selection', () => {
		const { container } = mount(
			<Menubar>
				<MenubarMenu value="file">
					<MenubarTrigger>File</MenubarTrigger>
					<MenubarContent>
						<MenubarItem>New</MenubarItem>
						<MenubarItem>Save</MenubarItem>
					</MenubarContent>
				</MenubarMenu>
				<MenubarMenu value="disabled-menu">
					<MenubarTrigger disabled>Disabled</MenubarTrigger>
					<MenubarContent>
						<MenubarItem>Never</MenubarItem>
					</MenubarContent>
				</MenubarMenu>
				<MenubarMenu value="edit">
					<MenubarTrigger>Edit</MenubarTrigger>
					<MenubarContent>
						<MenubarItem>Undo</MenubarItem>
						<MenubarItem>Redo</MenubarItem>
					</MenubarContent>
				</MenubarMenu>
			</Menubar>,
		);

		const menubar = container.querySelector('[role="menubar"]');
		expect(menubar).not.toBeNull();
		const triggers = Array.from(container.querySelectorAll<HTMLButtonElement>('button[role="menuitem"]'));
		expect(triggers).toHaveLength(3);

		// Closed trigger ArrowRight skips disabled menu and focuses Edit trigger
		act(() => triggers[0].focus());
		act(() => {
			triggers[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
		});
		expect(document.activeElement).toBe(triggers[2]);

		// Open File menu then press ArrowRight inside content to switch directly to Edit menu
		act(() => triggers[0].click());
		let menu = document.body.querySelector<HTMLDivElement>('[role="menu"]')!;
		expect(menu.textContent).toContain('New');

		act(() => {
			menu.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
		});
		menu = document.body.querySelector<HTMLDivElement>('[role="menu"]')!;
		expect(menu.textContent).toContain('Undo');

		const editItems = Array.from(menu.querySelectorAll<HTMLDivElement>('[role="menuitem"]'));
		act(() => {
			editItems[1].dispatchEvent(new MouseEvent('pointermove', { bubbles: true }));
		});
		expect(editItems[1].getAttribute('data-highlighted')).toBe('true');

		act(() => editItems[1].click());
		expect(document.body.querySelector('[role="menu"]')).toBeNull();
		expect(document.activeElement).toBe(triggers[2]);
	});

	it('hides empty CommandGroup when child items are filtered out and highlights CommandItem on hover', () => {
		const { container } = mount(
			<Command>
				<CommandInput placeholder="Search..." />
				<CommandList>
					<CommandGroup data-testid="group-fruits" heading="Fruits">
						<CommandItem value="apple">Apple</CommandItem>
					</CommandGroup>
					<CommandGroup data-testid="group-tools" heading="Tools">
						<CommandItem value="hammer">Hammer</CommandItem>
						<CommandItem value="wrench">Wrench</CommandItem>
					</CommandGroup>
				</CommandList>
			</Command>,
		);

		const input = container.querySelector<HTMLInputElement>('input')!;
		const fruitsGroup = container.querySelector<HTMLDivElement>('[data-testid="group-fruits"]')!;
		const toolsGroup = container.querySelector<HTMLDivElement>('[data-testid="group-tools"]')!;
		const wrenchItem = Array.from(toolsGroup.querySelectorAll<HTMLDivElement>('[tabindex="-1"]'))[1];

		expect(fruitsGroup.hidden).toBe(false);
		expect(toolsGroup.hidden).toBe(false);

		act(() => {
			wrenchItem.dispatchEvent(new MouseEvent('pointermove', { bubbles: true }));
		});
		expect(wrenchItem.getAttribute('data-selected')).toBe('true');

		const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
		act(() => {
			setter.call(input, 'hammer');
			input.dispatchEvent(new Event('input', { bubbles: true }));
		});

		expect(fruitsGroup.hidden).toBe(true);
		expect(toolsGroup.hidden).toBe(false);
	});

	it('delays NavigationMenu close on mouse leave and cancels it on re-enter', () => {
		vi.useFakeTimers();
		const { container } = mount(
			<NavigationMenu viewport={false}>
				<NavigationMenuList>
					<NavigationMenuItem value="docs">
						<NavigationMenuTrigger>Docs</NavigationMenuTrigger>
						<NavigationMenuContent data-testid="nav-panel">Panel content</NavigationMenuContent>
					</NavigationMenuItem>
				</NavigationMenuList>
			</NavigationMenu>,
		);

		const nav = container.querySelector('nav')!;
		const trigger = container.querySelector<HTMLButtonElement>('button')!;
		act(() => trigger.click());
		expect(container.querySelector('[data-testid="nav-panel"]')).not.toBeNull();

		act(() => {
			nav.dispatchEvent(new MouseEvent('mouseout', { bubbles: true, relatedTarget: document.body }));
			vi.advanceTimersByTime(80);
		});
		expect(container.querySelector('[data-testid="nav-panel"]')).not.toBeNull();

		act(() => {
			nav.dispatchEvent(new MouseEvent('mouseover', { bubbles: true, relatedTarget: document.body }));
			vi.advanceTimersByTime(200);
		});
		expect(container.querySelector('[data-testid="nav-panel"]')).not.toBeNull();

		act(() => {
			nav.dispatchEvent(new MouseEvent('mouseout', { bubbles: true, relatedTarget: document.body }));
			vi.advanceTimersByTime(200);
		});
		expect(container.querySelector('[data-testid="nav-panel"]')).toBeNull();
	});

	it('tracks separate start and end directions and disables inactive MessageScrollerButtons', () => {
		class MockResizeObserver {
			observe() {}
			disconnect() {}
			unobserve() {}
		}
		vi.stubGlobal('ResizeObserver', MockResizeObserver);

		const { container } = mount(
			<MessageScrollerProvider>
				<MessageScrollerViewport>
					<MessageScrollerContent>Messages</MessageScrollerContent>
				</MessageScrollerViewport>
				<MessageScrollerButton direction="start" />
				<MessageScrollerButton direction="end" />
			</MessageScrollerProvider>,
		);

		const viewport = container.querySelector('[data-slot="message-scroller-viewport"]') as HTMLDivElement;
		const startBtn = container.querySelector<HTMLButtonElement>('[data-direction="start"]')!;
		const endBtn = container.querySelector<HTMLButtonElement>('[data-direction="end"]')!;

		let scrollTop = 0;
		Object.defineProperty(viewport, 'clientHeight', { configurable: true, get: () => 100 });
		Object.defineProperty(viewport, 'scrollHeight', { configurable: true, get: () => 600 });
		Object.defineProperty(viewport, 'scrollTop', {
			configurable: true,
			get: () => scrollTop,
			set: (v: number) => {
				scrollTop = v;
			},
		});

		// At top: start is inactive (disabled, tabIndex=-1, aria-hidden="true"), end is active
		act(() => {
			viewport.dispatchEvent(new Event('scroll'));
		});
		expect(startBtn.getAttribute('data-active')).toBe('false');
		expect(startBtn.disabled).toBe(true);
		expect(startBtn.tabIndex).toBe(-1);
		expect(startBtn.getAttribute('aria-hidden')).toBe('true');

		expect(endBtn.getAttribute('data-active')).toBe('true');
		expect(endBtn.disabled).toBe(false);
		expect(endBtn.tabIndex).toBe(0);
		expect(endBtn.getAttribute('aria-hidden')).toBeNull();

		// At bottom: start is active, end is inactive
		scrollTop = 500;
		act(() => {
			viewport.dispatchEvent(new Event('scroll'));
		});
		expect(startBtn.getAttribute('data-active')).toBe('true');
		expect(startBtn.disabled).toBe(false);
		expect(endBtn.getAttribute('data-active')).toBe('false');
		expect(endBtn.disabled).toBe(true);
		expect(endBtn.tabIndex).toBe(-1);
		expect(endBtn.getAttribute('aria-hidden')).toBe('true');
	});

	it('avoids over-drag clamp reverse jump in ResizablePanelGroup', () => {
		const { container } = mount(
			<ResizablePanelGroup direction="horizontal">
				<ResizablePanel>Left</ResizablePanel>
				<ResizableHandle />
				<ResizablePanel>Right</ResizablePanel>
			</ResizablePanelGroup>,
		);

		const group = container.querySelector<HTMLDivElement>('[data-slot="resizable-panel-group"]')!;
		const panels = Array.from(container.querySelectorAll<HTMLDivElement>('[data-slot="resizable-panel"]'));
		const handle = container.querySelector<HTMLDivElement>('[data-slot="resizable-handle"]')!;
		vi.spyOn(group, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 1000, 400));

		act(() => {
			handle.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, cancelable: true, clientX: 500 }));
		});
		// Over-drag to +60% (panel 0 clamps at 90%, panel 1 at 10%)
		act(() => {
			window.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 1100 }));
		});
		expect(panels[0].style.flex).toContain('90%');
		expect(panels[1].style.flex).toContain('10%');

		// Pull back slightly to +55% (still beyond clamp): must stay at 90%/10% without jumping to 85%/15%
		act(() => {
			window.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 1050 }));
		});
		expect(panels[0].style.flex).toContain('90%');
		expect(panels[1].style.flex).toContain('10%');

		// Pull back inside valid range to +20% (50 + 20 = 70% / 30%)
		act(() => {
			window.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 700 }));
		});
		expect(panels[0].style.flex).toContain('70%');
		expect(panels[1].style.flex).toContain('30%');

		act(() => {
			window.dispatchEvent(new MouseEvent('pointerup', { bubbles: true }));
		});
	});

	it('supports Calendar arrow navigation and omits literal "undefined" class names across Calendar, Attachment, and Breadcrumb', () => {
		const { container } = mount(
			<div>
				<Calendar defaultMonth={new Date(2024, 1, 1)} selected={new Date(2024, 1, 10)} />
				<Attachment size="default" orientation="horizontal">
					<AttachmentMedia variant="icon">I</AttachmentMedia>
					<AttachmentContent>
						<AttachmentTitle>report.pdf</AttachmentTitle>
					</AttachmentContent>
				</Attachment>
				<Breadcrumb>
					<BreadcrumbList>
						<BreadcrumbItem>
							<BreadcrumbLink href="/">Home</BreadcrumbLink>
						</BreadcrumbItem>
						<BreadcrumbSeparator />
						<BreadcrumbItem>
							<BreadcrumbPage>Docs</BreadcrumbPage>
						</BreadcrumbItem>
					</BreadcrumbList>
				</Breadcrumb>
			</div>,
		);

		const allElements = Array.from(container.querySelectorAll('*'));
		for (const el of allElements) {
			if (typeof el.className === 'string') {
				expect(el.className).not.toContain('undefined');
			}
		}

		const feb10 = Array.from(container.querySelectorAll<HTMLButtonElement>('[data-day]')).find((btn) => btn.getAttribute('data-selected') === 'true')!;
		act(() => feb10.focus());
		act(() => {
			feb10.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
		});
		expect((document.activeElement as HTMLElement)?.textContent).toBe('11');

		act(() => {
			document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
		});
		expect((document.activeElement as HTMLElement)?.textContent).toBe('18');
	});
});
