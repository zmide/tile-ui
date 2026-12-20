import { createApp, defineComponent, h, nextTick, ref } from 'vue';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
	AlertDialog,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogOverlay,
	AlertDialogTitle,
	Avatar,
	AvatarFallback,
	AvatarImage,
	Button,
	Calendar,
	Combobox,
	Command,
	CommandDialog,
	CommandGroup,
	CommandInput,
	CommandItem,
	CommandList,
	ContextMenu,
	ContextMenuCheckboxItem,
	ContextMenuContent,
	ContextMenuItem,
	ContextMenuTrigger,
	Dialog,
	DialogContent,
	DialogTrigger,
	DropdownMenu,
	DropdownMenuCheckboxItem,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
	Field,
	FieldLabel,
	HoverCard,
	HoverCardContent,
	HoverCardTrigger,
	Input,
	InputOTP,
	InputOTPGroup,
	InputOTPSlot,
	Menubar,
	MenubarContent,
	MenubarItem,
	MenubarMenu,
	MenubarTrigger,
	MessageScroller,
	MessageScrollerButton,
	MessageScrollerContent,
	MessageScrollerProvider,
	MessageScrollerViewport,
	NativeSelect,
	NativeSelectOptGroup,
	NativeSelectOption,
	NavigationMenu,
	NavigationMenuContent,
	NavigationMenuItem,
	NavigationMenuList,
	NavigationMenuTrigger,
	Popover,
	PopoverContent,
	PopoverTrigger,
	ResizableHandle,
	ResizablePanel,
	ResizablePanelGroup,
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
	Sheet,
	SheetContent,
	Sidebar,
	SidebarProvider,
	SidebarRail,
	Slider,
	SliderRange,
	SliderThumb,
	SliderTrack,
	Textarea,
	ToggleGroup,
	ToggleGroupItem,
} from '../src';
import { useClickOutside, useKeyPress, useMediaQuery } from '../src/composables';

const apps: Array<ReturnType<typeof createApp>> = [];

function createPointerEvent(type: string, init: MouseEventInit & { pointerId?: number } = {}) {
	if (typeof PointerEvent !== 'undefined') {
		return new PointerEvent(type, { bubbles: true, cancelable: true, ...init });
	}
	const event = new MouseEvent(type, { bubbles: true, cancelable: true, ...init });
	Object.defineProperty(event, 'pointerId', { value: init.pointerId ?? 1 });
	return event;
}

afterEach(() => {
	for (const app of apps.splice(0)) app.unmount();
	document.body.innerHTML = '';
	document.body.style.overflow = '';
	vi.useRealTimers();
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
});

function mountVue(component: Parameters<typeof createApp>[0]) {
	const container = document.createElement('div');
	document.body.appendChild(container);
	const app = createApp(component);
	apps.push(app);
	app.mount(container);
	return { container, app };
}

describe('Vue layout, style, and logic regression fixes', () => {
	it('cleans up composable listeners on unmount without leaking', () => {
		const outsideHandler = vi.fn();
		const keyHandler = vi.fn();
		const removeMediaListener = vi.fn();
		vi.stubGlobal('matchMedia', () => ({
			matches: false,
			media: '(min-width: 768px)',
			addEventListener: vi.fn(),
			removeEventListener: removeMediaListener,
		}));

		const Harness = defineComponent({
			setup() {
				const el = ref<HTMLElement | null>(null);
				useClickOutside(el, outsideHandler);
				useKeyPress('Escape', keyHandler);
				useMediaQuery('(min-width: 768px)');
				return () => h('div', { ref: el }, 'target');
			},
		});

		const { app } = mountVue(Harness);
		window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
		expect(keyHandler).toHaveBeenCalledTimes(1);

		app.unmount();
		apps.pop();

		window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
		document.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
		expect(keyHandler).toHaveBeenCalledTimes(1);
		expect(outsideHandler).not.toHaveBeenCalled();
		expect(removeMediaListener).toHaveBeenCalledTimes(1);
	});

	it('forwards attrs, required, merged ARIA, and composed onInput on Textarea and Input', () => {
		const onInput = vi.fn();
		const onUpdate = vi.fn();
		const { container } = mountVue({
			setup: () => () =>
				h('div', [
					h(Textarea, {
						id: 'bio',
						label: 'Bio',
						required: true,
						name: 'bio',
						maxlength: 200,
						error: 'Too short',
						'aria-describedby': 'custom-hint',
						onInput,
						'onUpdate:modelValue': onUpdate,
					}),
					h(Input, {
						id: 'nick',
						helperText: 'Visible publicly',
						'aria-invalid': 'true',
						'aria-describedby': 'extra-desc',
					}),
				]),
		});

		const textarea = container.querySelector('textarea')!;
		expect(textarea.name).toBe('bio');
		expect(textarea.maxLength).toBe(200);
		expect(textarea.required).toBe(true);
		expect(textarea.getAttribute('aria-invalid')).toBe('true');
		expect(textarea.getAttribute('aria-describedby')).toBe('custom-hint bio-error');

		textarea.value = 'hello';
		textarea.dispatchEvent(new Event('input', { bubbles: true }));
		expect(onInput).toHaveBeenCalledTimes(1);
		expect(onUpdate).toHaveBeenCalledWith('hello');

		const input = container.querySelector('input')!;
		expect(input.getAttribute('aria-invalid')).toBe('true');
		expect(input.getAttribute('aria-describedby')).toBe('extra-desc nick-helper');
	});

	it('supports orientation and group disabled on ToggleGroup', () => {
		const onUpdate = vi.fn();
		const { container } = mountVue({
			setup: () => () =>
				h(
					ToggleGroup,
					{ type: 'single', orientation: 'vertical', disabled: true, 'onUpdate:modelValue': onUpdate },
					{ default: () => [h(ToggleGroupItem, { value: 'a' }, { default: () => 'A' })] },
				),
		});
		const group = container.querySelector('[role="group"]')!;
		const button = container.querySelector('button')!;
		expect(group.getAttribute('data-orientation')).toBe('vertical');
		expect(group.getAttribute('aria-disabled')).toBe('true');
		expect(button.disabled).toBe(true);
		button.click();
		expect(onUpdate).not.toHaveBeenCalled();
	});

	it('allows typing space in Combobox search without selecting an item', async () => {
		const onUpdate = vi.fn();
		const { container } = mountVue({
			setup: () => () =>
				h(Combobox, {
					items: [{ value: 'ny', label: 'New York' }],
					'onUpdate:value': onUpdate,
				}),
		});
		const trigger = container.querySelector<HTMLButtonElement>('button')!;
		trigger.click();
		await nextTick();

		const input = document.body.querySelector<HTMLInputElement>('input')!;
		const spaceEvent = new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true });
		input.dispatchEvent(spaceEvent);
		expect(spaceEvent.defaultPrevented).toBe(false);
		expect(onUpdate).not.toHaveBeenCalled();
	});

	it('keeps HoverCard open when moving pointer from trigger to content', async () => {
		vi.useFakeTimers();
		const { container } = mountVue({
			setup: () => () =>
				h(
					HoverCard,
					{ openDelay: 0, closeDelay: 100 },
					{
						default: () => [
							h(HoverCardTrigger, null, { default: () => 'Hover' }),
							h(HoverCardContent, { 'data-testid': 'vue-card-content' }, { default: () => 'Details' }),
						],
					},
				),
		});
		const trigger = container.querySelector('button')!;
		trigger.dispatchEvent(new Event('pointerenter'));
		vi.advanceTimersByTime(10);
		await nextTick();

		const content = document.body.querySelector('[data-testid="vue-card-content"]')!;
		expect(content.getAttribute('data-state')).toBe('open');
		expect(content.textContent).toContain('Details');

		trigger.dispatchEvent(new Event('pointerleave'));
		vi.advanceTimersByTime(50);
		content.dispatchEvent(new Event('pointerenter'));
		vi.advanceTimersByTime(200);
		await nextTick();

		expect(content.getAttribute('data-state')).toBe('open');
	});

	it('unwraps $el and avoids duplicate clicks on PopoverTrigger and DialogTrigger with asChild', async () => {
		const popChildClick = vi.fn();
		const dlgChildClick = vi.fn();
		const { container } = mountVue({
			setup: () => () =>
				h('div', [
					h(Popover, null, {
						default: () => [
							h(PopoverTrigger, { asChild: true }, { default: () => [h(Button, { onClick: popChildClick }, { default: () => 'Open Pop' })] }),
							h(PopoverContent, null, { default: () => 'Popover body' }),
						],
					}),
					h(Dialog, null, {
						default: () => [
							h(DialogTrigger, { asChild: true }, { default: () => [h(Button, { onClick: dlgChildClick }, { default: () => 'Open Dlg' })] }),
							h(DialogContent, null, { default: () => 'Dialog body' }),
						],
					}),
				]),
		});

		const [popBtn, dlgBtn] = Array.from(container.querySelectorAll('button'));
		popBtn.click();
		await nextTick();
		expect(popChildClick).toHaveBeenCalledTimes(1);
		expect(document.body.textContent).toContain('Popover body');

		dlgBtn.click();
		await nextTick();
		expect(dlgChildClick).toHaveBeenCalledTimes(1);
		expect(document.body.textContent).toContain('Dialog body');
	});

	it('does not overwrite body overflow when closed Dialog mounts or unmounts, and ref-counts nested Dialogs', async () => {
		document.body.style.overflow = 'scroll';
		const openA = ref(false);
		const openB = ref(false);
		const { app } = mountVue({
			setup: () => () =>
				h('div', [
					h(Dialog, { open: openA.value }, { default: () => [h(DialogContent, null, { default: () => 'A' })] }),
					h(Dialog, { open: openB.value }, { default: () => [h(DialogContent, null, { default: () => 'B' })] }),
				]),
		});

		expect(document.body.style.overflow).toBe('scroll');

		openA.value = true;
		await nextTick();
		expect(document.body.style.overflow).toBe('hidden');

		openB.value = true;
		await nextTick();
		expect(document.body.style.overflow).toBe('hidden');

		openA.value = false;
		await nextTick();
		expect(document.body.style.overflow).toBe('hidden');

		openB.value = false;
		await nextTick();
		expect(document.body.style.overflow).toBe('scroll');

		app.unmount();
		apps.pop();
		expect(document.body.style.overflow).toBe('scroll');
	});

	it('reacts to dynamic disabled changes in InputOTP and closes CommandDialog on document Escape', async () => {
		const disabled = ref(false);
		const cmdOpen = ref(true);
		const onUpdateOpen = vi.fn((next: boolean) => {
			cmdOpen.value = next;
		});
		const { container } = mountVue({
			setup: () => () =>
				h('div', [
					h(
						InputOTP,
						{ maxLength: 2, disabled: disabled.value },
						{
							default: () => [h(InputOTPGroup, null, { default: () => [h(InputOTPSlot, { index: 0 }), h(InputOTPSlot, { index: 1 })] })],
						},
					),
					h(CommandDialog, { open: cmdOpen.value, 'onUpdate:open': onUpdateOpen }, { default: () => 'Commands' }),
				]),
		});

		const slots = container.querySelectorAll<HTMLInputElement>('input');
		expect(slots[0].disabled).toBe(false);
		disabled.value = true;
		await nextTick();
		expect(slots[0].disabled).toBe(true);

		document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
		await nextTick();
		expect(onUpdateOpen).toHaveBeenCalledTimes(1);
		expect(onUpdateOpen).toHaveBeenCalledWith(false);
	});

	it('assigns context.labelId to FieldLabel id without colliding with the control id', () => {
		const { container } = mountVue({
			setup: () => () =>
				h(
					Field,
					{ name: 'username' },
					{
						default: () => [h(FieldLabel, null, { default: () => 'Username' }), h('input', { id: 'username' })],
					},
				),
		});

		const label = container.querySelector('label')!;
		const input = container.querySelector('input')!;
		expect(label.id).toBe('username-label');
		expect(label.getAttribute('for')).toBe('username');
		expect(label.id).not.toBe(input.id);
	});

	it('applies attrs only to <select> and not the wrapper div in NativeSelect', () => {
		const onFocus = vi.fn();
		const { container } = mountVue({
			setup: () => () =>
				h(
					NativeSelect,
					{
						id: 'country',
						style: { minWidth: '160px' },
						'aria-label': 'Country',
						class: 'custom-select',
						onFocus,
					},
					{
						default: () => [
							h(
								NativeSelectOptGroup,
								{ label: 'Regions', 'data-group': 'regions' },
								{ default: () => [h(NativeSelectOption, { value: 'us', 'data-opt': 'us' }, { default: () => 'US' })] },
							),
						],
					},
				),
		});

		const wrapper = container.firstElementChild as HTMLElement;
		const select = container.querySelector('select')!;
		expect(wrapper.tagName).toBe('DIV');
		expect(wrapper.hasAttribute('id')).toBe(false);
		expect(wrapper.getAttribute('style')).toBeNull();
		expect(wrapper.hasAttribute('aria-label')).toBe(false);
		expect(wrapper.className).not.toContain('custom-select');

		expect(select.id).toBe('country');
		expect(select.style.minWidth).toBe('160px');
		expect(select.getAttribute('aria-label')).toBe('Country');
		expect(select.className).toContain('custom-select');
		select.dispatchEvent(new FocusEvent('focus'));
		expect(onFocus).toHaveBeenCalledTimes(1);
	});

	it('initializes InputOTP activeIndex to -1, clears on blur outside root, and rejects disallowed characters without deleting digits', async () => {
		const value = ref('12');
		const onUpdate = vi.fn((next: string) => {
			value.value = next;
		});
		const { container } = mountVue({
			setup: () => () =>
				h('div', [
					h(
						InputOTP,
						{ modelValue: value.value, maxLength: 4, mode: 'numeric', 'onUpdate:modelValue': onUpdate },
						{
							default: () => [
								h(InputOTPGroup, null, {
									default: () => [0, 1, 2, 3].map((index) => h(InputOTPSlot, { key: index, index })),
								}),
							],
						},
					),
					h('button', { id: 'outside-btn' }, 'Outside'),
				]),
		});

		const slots = Array.from(container.querySelectorAll<HTMLElement>('[data-slot="input-otp-slot"]'));
		const inputs = Array.from(container.querySelectorAll<HTMLInputElement>('input'));
		const outside = container.querySelector<HTMLButtonElement>('#outside-btn')!;

		expect(slots.every((slot) => slot.getAttribute('data-active') === 'false')).toBe(true);

		inputs[0].dispatchEvent(new FocusEvent('focus'));
		await nextTick();
		expect(slots[0].getAttribute('data-active')).toBe('true');

		// Disallowed non-empty character should be rejected without modifying value or shifting digits
		inputs[0].value = 'a';
		inputs[0].dispatchEvent(new Event('input', { bubbles: true }));
		await nextTick();
		expect(onUpdate).not.toHaveBeenCalled();
		expect(value.value).toBe('12');
		expect(inputs[0].value).toBe('1');

		// Moving focus between slots keeps OTP active
		inputs[0].dispatchEvent(new FocusEvent('blur', { relatedTarget: inputs[1] }));
		inputs[1].dispatchEvent(new FocusEvent('focus'));
		await nextTick();
		expect(slots[1].getAttribute('data-active')).toBe('true');

		// Blur leaving root resets activeIndex to -1
		inputs[1].dispatchEvent(new FocusEvent('blur', { relatedTarget: outside }));
		await nextTick();
		expect(slots.every((slot) => slot.getAttribute('data-active') === 'false')).toBe(true);

		// Safe paste when activeIndex === -1 starts at index 0
		const pasteEvent = new Event('paste', { bubbles: true, cancelable: true }) as ClipboardEvent;
		Object.defineProperty(pasteEvent, 'clipboardData', {
			value: { getData: () => '9876' },
		});
		inputs[0].dispatchEvent(pasteEvent);
		await nextTick();
		expect(value.value).toBe('9876');
	});

	it('supports Slider PageUp/PageDown, horizontal ArrowUp/ArrowDown, vertical bottom-up math, and pointer capture fallback cleanup', async () => {
		const horizontalValue = ref(50);
		const verticalValue = ref(25);
		const { container, app } = mountVue({
			setup: () => () =>
				h('div', [
					h(
						Slider,
						{
							modelValue: horizontalValue.value,
							min: 0,
							max: 100,
							step: 2,
							'onUpdate:modelValue': (next: number) => {
								horizontalValue.value = next;
							},
						},
						{ default: () => [h(SliderTrack, null, { default: () => [h(SliderRange)] }), h(SliderThumb)] },
					),
					h(
						Slider,
						{
							modelValue: verticalValue.value,
							orientation: 'vertical',
							min: 0,
							max: 100,
							step: 5,
							'onUpdate:modelValue': (next: number) => {
								verticalValue.value = next;
							},
						},
						{ default: () => [h(SliderTrack, null, { default: () => [h(SliderRange)] }), h(SliderThumb)] },
					),
				]),
		});

		const thumbs = container.querySelectorAll<HTMLElement>('[role="slider"]');
		const horizontalThumb = thumbs[0];
		const verticalThumb = thumbs[1];
		const verticalRoot = container.querySelector<HTMLElement>('[data-orientation="vertical"]')!;
		const verticalRange = verticalRoot.firstElementChild!.firstElementChild as HTMLElement;

		horizontalThumb.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true, cancelable: true }));
		await nextTick();
		expect(horizontalValue.value).toBe(52);

		horizontalThumb.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageUp', bubbles: true, cancelable: true }));
		await nextTick();
		expect(horizontalValue.value).toBe(72);

		horizontalThumb.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageDown', bubbles: true, cancelable: true }));
		await nextTick();
		expect(horizontalValue.value).toBe(52);

		horizontalThumb.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
		await nextTick();
		expect(horizontalValue.value).toBe(50);

		// Vertical bottom-up styling
		expect(verticalRange.style.top).toBe('auto');
		expect(verticalRange.style.bottom).toBe('0px');
		expect(verticalRange.style.height).toBe('25%');
		expect(verticalThumb.style.top).toBe('75%');

		// Vertical bottom-up keyboard (ArrowUp increases, ArrowDown decreases)
		verticalThumb.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true, cancelable: true }));
		await nextTick();
		expect(verticalValue.value).toBe(30);

		// Vertical pointer math + throwing setPointerCapture fallback
		vi.spyOn(verticalRoot, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 100, 20, 200));
		verticalRoot.setPointerCapture = () => {
			throw new Error('unsupported');
		};
		verticalRoot.dispatchEvent(createPointerEvent('pointerdown', { pointerId: 1, clientY: 150 }));
		await nextTick();
		expect(verticalValue.value).toBe(75);

		document.dispatchEvent(createPointerEvent('pointermove', { pointerId: 1, clientY: 260 }));
		await nextTick();
		expect(verticalValue.value).toBe(20);

		document.dispatchEvent(createPointerEvent('pointerup', { pointerId: 1, clientY: 260 }));
		document.dispatchEvent(createPointerEvent('pointermove', { pointerId: 1, clientY: 100 }));
		await nextTick();
		expect(verticalValue.value).toBe(20);

		// Unmount during active drag cleans up document listeners
		verticalRoot.dispatchEvent(createPointerEvent('pointerdown', { pointerId: 2, clientY: 150 }));
		app.unmount();
		apps.pop();
		document.dispatchEvent(createPointerEvent('pointermove', { pointerId: 2, clientY: 100 }));
		expect(verticalValue.value).toBe(75);
	});

	it('supports roving tabindex and orientation-aware keyboard navigation skipping disabled items in ToggleGroup', async () => {
		const { container } = mountVue({
			setup: () => () =>
				h('div', [
					h(
						ToggleGroup,
						{ type: 'single', orientation: 'horizontal', 'data-testid': 'h-group' },
						{
							default: () => [
								h(ToggleGroupItem, { value: 'a' }, { default: () => 'A' }),
								h(ToggleGroupItem, { value: 'b', disabled: true }, { default: () => 'B' }),
								h(ToggleGroupItem, { value: 'c' }, { default: () => 'C' }),
							],
						},
					),
					h(
						ToggleGroup,
						{ type: 'single', orientation: 'vertical', 'data-testid': 'v-group' },
						{
							default: () => [h(ToggleGroupItem, { value: 'x' }, { default: () => 'X' }), h(ToggleGroupItem, { value: 'y' }, { default: () => 'Y' })],
						},
					),
				]),
		});
		await nextTick();

		const hButtons = Array.from(container.querySelectorAll<HTMLButtonElement>('[data-testid="h-group"] button'));
		expect(hButtons.map((btn) => btn.tabIndex)).toEqual([0, -1, -1]);

		hButtons[0].focus();
		hButtons[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
		await nextTick();
		expect(document.activeElement).toBe(hButtons[2]);
		expect(hButtons.map((btn) => btn.tabIndex)).toEqual([-1, -1, 0]);

		// ArrowDown is ignored in horizontal orientation
		hButtons[2].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
		await nextTick();
		expect(document.activeElement).toBe(hButtons[2]);

		hButtons[2].dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true, cancelable: true }));
		await nextTick();
		expect(document.activeElement).toBe(hButtons[0]);

		const vButtons = Array.from(container.querySelectorAll<HTMLButtonElement>('[data-testid="v-group"] button'));
		vButtons[0].focus();
		vButtons[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
		await nextTick();
		expect(document.activeElement).toBe(vButtons[1]);
	});

	it('hides AvatarImage while loading or broken and shows it once loaded', async () => {
		const { container } = mountVue({
			setup: () => () =>
				h(Avatar, null, {
					default: () => [h(AvatarImage, { src: '/broken.png', alt: 'User' }), h(AvatarFallback, null, { default: () => 'JD' })],
				}),
		});
		await nextTick();

		const img = container.querySelector('img')!;
		expect(img.hidden).toBe(true);
		expect(container.textContent).toContain('JD');

		img.dispatchEvent(new Event('error'));
		await nextTick();
		expect(img.hidden).toBe(true);
		expect(container.textContent).toContain('JD');

		img.dispatchEvent(new Event('load'));
		await nextTick();
		expect(img.hidden).toBe(false);
		expect(container.textContent).not.toContain('JD');
	});

	it('does not dismiss AlertDialog when clicking overlay or inline backdrop', async () => {
		const open = ref(true);
		const onUpdateOpen = vi.fn((next: boolean) => {
			open.value = next;
		});
		mountVue({
			setup: () => () =>
				h(
					AlertDialog,
					{ open: open.value, 'onUpdate:open': onUpdateOpen },
					{
						default: () => [
							h(AlertDialogOverlay, { 'data-testid': 'explicit-overlay' }),
							h(AlertDialogContent, null, {
								default: () => [h(AlertDialogTitle, null, { default: () => 'Confirm' }), h(AlertDialogDescription, null, { default: () => 'Are you sure?' })],
							}),
						],
					},
				),
		});
		await nextTick();

		const explicitOverlay = document.body.querySelector<HTMLElement>('[data-testid="explicit-overlay"]')!;
		const dialog = document.body.querySelector<HTMLElement>('[role="alertdialog"]')!;
		const inlineOverlay = dialog.previousElementSibling as HTMLElement;

		explicitOverlay.click();
		inlineOverlay.click();
		await nextTick();

		expect(open.value).toBe(true);
		expect(onUpdateOpen).not.toHaveBeenCalled();
	});

	it('highlights SelectItem on pointermove, sets aria-disabled, and restores focus to SelectTrigger on selection', async () => {
		const selected = ref<string | undefined>(undefined);
		const { container } = mountVue({
			setup: () => () =>
				h(
					Select,
					{
						defaultOpen: true,
						value: selected.value,
						'onUpdate:value': (next: string) => {
							selected.value = next;
						},
					},
					{
						default: () => [
							h(SelectTrigger, { id: 'sel-trigger' }, { default: () => [h(SelectValue, { placeholder: 'Pick' })] }),
							h(SelectContent, null, {
								default: () => [
									h(SelectItem, { value: 'a' }, { default: () => 'Alpha' }),
									h(SelectItem, { value: 'b', disabled: true }, { default: () => 'Beta' }),
								],
							}),
						],
					},
				),
		});
		await nextTick();

		const trigger = container.querySelector<HTMLButtonElement>('#sel-trigger')!;
		const options = Array.from(document.body.querySelectorAll<HTMLElement>('[role="option"]'));
		expect(options[1].getAttribute('aria-disabled')).toBe('true');

		options[1].dispatchEvent(createPointerEvent('pointermove'));
		expect(options[1].getAttribute('data-highlighted')).toBeNull();

		options[0].dispatchEvent(createPointerEvent('pointermove'));
		expect(options[0].getAttribute('data-highlighted')).toBe('true');

		options[0].click();
		await nextTick();
		expect(selected.value).toBe('a');
		expect(document.activeElement).toBe(trigger);
	});

	it('places Combobox listbox role/id on list element, sets native disabled on trigger, and restores focus on selection', async () => {
		const { container } = mountVue({
			setup: () => () =>
				h('div', [
					h(Combobox, {
						items: [{ value: 'ny', label: 'New York' }],
					}),
					h(Combobox, {
						items: [{ value: 'la', label: 'Los Angeles' }],
						disabled: true,
					}),
				]),
		});

		const [trigger, disabledTrigger] = Array.from(container.querySelectorAll<HTMLButtonElement>('button'));
		expect(disabledTrigger.disabled).toBe(true);

		trigger.click();
		await nextTick();

		const searchInput = document.body.querySelector<HTMLInputElement>('input[role="combobox"]')!;
		const listbox = document.body.querySelector<HTMLElement>('[role="listbox"]')!;
		expect(listbox.id).toBe(searchInput.getAttribute('aria-controls'));
		expect(listbox.contains(searchInput)).toBe(false);

		const option = listbox.querySelector<HTMLElement>('[role="option"]')!;
		option.click();
		await nextTick();
		expect(document.activeElement).toBe(trigger);
	});

	it('highlights DropdownMenu and ContextMenu items on pointermove and restores focus on DropdownMenu selection', async () => {
		const { container } = mountVue({
			setup: () => () =>
				h('div', [
					h(
						DropdownMenu,
						{ defaultOpen: true },
						{
							default: () => [
								h(DropdownMenuTrigger, { id: 'dm-trigger' }, { default: () => 'Actions' }),
								h(DropdownMenuContent, null, {
									default: () => [
										h(DropdownMenuItem, null, { default: () => 'Edit' }),
										h(DropdownMenuCheckboxItem, { disabled: true }, { default: () => 'Disabled Check' }),
									],
								}),
							],
						},
					),
					h(
						ContextMenu,
						{ defaultOpen: true },
						{
							default: () => [
								h(ContextMenuTrigger, null, { default: () => 'Area' }),
								h(ContextMenuContent, null, {
									default: () => [h(ContextMenuItem, null, { default: () => 'Copy' }), h(ContextMenuCheckboxItem, null, { default: () => 'Pin' })],
								}),
							],
						},
					),
				]),
		});
		await nextTick();

		const dmTrigger = container.querySelector<HTMLButtonElement>('#dm-trigger')!;
		const menus = Array.from(document.body.querySelectorAll<HTMLElement>('[role="menu"]'));
		const dmItems = Array.from(menus[0].querySelectorAll<HTMLElement>('[role^="menuitem"]'));
		const cmItems = Array.from(menus[1].querySelectorAll<HTMLElement>('[role^="menuitem"]'));

		dmItems[1].dispatchEvent(createPointerEvent('pointermove'));
		expect(dmItems[1].getAttribute('data-highlighted')).toBeNull();

		dmItems[0].dispatchEvent(createPointerEvent('pointermove'));
		expect(dmItems[0].getAttribute('data-highlighted')).toBe('true');

		dmItems[0].click();
		await nextTick();
		expect(document.activeElement).toBe(dmTrigger);

		cmItems[1].dispatchEvent(createPointerEvent('pointermove'));
		expect(cmItems[1].getAttribute('data-highlighted')).toBe('true');
	});

	it('supports CommandInput ArrowDown/Home/End/Enter navigation, CommandItem pointermove highlight, and hides empty CommandGroup', async () => {
		const selected = vi.fn();
		const { container } = mountVue({
			setup: () => () =>
				h(Command, null, {
					default: () => [
						h(CommandInput, { placeholder: 'Search...' }),
						h(CommandList, null, {
							default: () => [
								h(
									CommandGroup,
									{ heading: 'Fruits', 'data-testid': 'fruits-group' },
									{
										default: () => [
											h(CommandItem, { value: 'apple', onSelect: selected }, { default: () => 'Apple' }),
											h(CommandItem, { value: 'banana', onSelect: selected }, { default: () => 'Banana' }),
										],
									},
								),
								h(
									CommandGroup,
									{ heading: 'Tools', 'data-testid': 'tools-group' },
									{
										default: () => [h(CommandItem, { value: 'hammer', onSelect: selected }, { default: () => 'Hammer' })],
									},
								),
							],
						}),
					],
				}),
		});
		await nextTick();

		const input = container.querySelector<HTMLInputElement>('input')!;
		const fruitsGroup = container.querySelector<HTMLElement>('[data-testid="fruits-group"]')!;
		const toolsGroup = container.querySelector<HTMLElement>('[data-testid="tools-group"]')!;
		const items = Array.from(container.querySelectorAll<HTMLElement>('[tabindex="-1"]'));

		expect(fruitsGroup.hidden).toBe(false);
		expect(toolsGroup.hidden).toBe(false);

		input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
		expect(items[0].getAttribute('data-selected')).toBe('true');

		input.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true, cancelable: true }));
		expect(items[2].getAttribute('data-selected')).toBe('true');

		input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true, cancelable: true }));
		expect(items[0].getAttribute('data-selected')).toBe('true');

		input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
		input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
		expect(selected).toHaveBeenCalledWith('banana');

		// Hover highlight on pointermove
		items[2].dispatchEvent(createPointerEvent('pointermove'));
		expect(items[2].getAttribute('data-selected')).toBe('true');

		// Filtering out all items in Tools group hides Tools group
		input.value = 'app';
		input.dispatchEvent(new Event('input', { bubbles: true }));
		await nextTick();
		expect(fruitsGroup.hidden).toBe(false);
		expect(toolsGroup.hidden).toBe(true);
	});

	it('exposes Menubar roles, switches menus on ArrowRight/ArrowLeft, highlights on pointermove, and restores focus on selection', async () => {
		const { container } = mountVue({
			setup: () => () =>
				h(Menubar, null, {
					default: () => [
						h(
							MenubarMenu,
							{ value: 'file' },
							{
								default: () => [
									h(MenubarTrigger, { id: 'mb-file' }, { default: () => 'File' }),
									h(MenubarContent, { 'data-testid': 'file-menu' }, { default: () => [h(MenubarItem, null, { default: () => 'New' })] }),
								],
							},
						),
						h(
							MenubarMenu,
							{ value: 'edit' },
							{
								default: () => [
									h(MenubarTrigger, { id: 'mb-edit' }, { default: () => 'Edit' }),
									h(MenubarContent, { 'data-testid': 'edit-menu' }, { default: () => [h(MenubarItem, null, { default: () => 'Undo' })] }),
								],
							},
						),
					],
				}),
		});
		await nextTick();

		const menubar = container.querySelector<HTMLElement>('[role="menubar"]')!;
		expect(menubar).toBeTruthy();

		const fileTrigger = container.querySelector<HTMLButtonElement>('#mb-file')!;
		const editTrigger = container.querySelector<HTMLButtonElement>('#mb-edit')!;
		expect(fileTrigger.getAttribute('role')).toBe('menuitem');
		expect(editTrigger.getAttribute('role')).toBe('menuitem');

		// Closed bar: ArrowRight moves focus to next trigger
		fileTrigger.focus();
		fileTrigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
		await nextTick();
		expect(document.activeElement).toBe(editTrigger);

		// Open File menu and press ArrowRight inside MenubarContent to switch to Edit menu
		fileTrigger.click();
		await nextTick();
		const fileContent = document.body.querySelector<HTMLElement>('[data-testid="file-menu"]')!;
		const editContent = document.body.querySelector<HTMLElement>('[data-testid="edit-menu"]')!;
		expect(fileContent.getAttribute('data-state')).toBe('open');

		fileContent.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
		await nextTick();
		expect(fileContent.getAttribute('data-state')).toBe('closed');
		expect(editContent.getAttribute('data-state')).toBe('open');

		// Hover highlight and focus restoration on item selection
		const undoItem = editContent.querySelector<HTMLElement>('[role="menuitem"]')!;
		undoItem.dispatchEvent(createPointerEvent('pointermove'));
		expect(undoItem.getAttribute('data-highlighted')).toBe('true');

		undoItem.click();
		await nextTick();
		expect(document.activeElement).toBe(editTrigger);
	});

	it('preserves caller style alongside transform/opacity on SheetContent', async () => {
		mountVue({
			setup: () => () =>
				h(
					Sheet,
					{ defaultOpen: true },
					{
						default: () => [
							h(
								SheetContent,
								{
									side: 'right',
									style: { '--sidebar-width': '18rem', width: '420px' },
								},
								{ default: () => 'Drawer body' },
							),
						],
					},
				),
		});
		await nextTick();

		const dialog = document.body.querySelector<HTMLElement>('[role="dialog"]')!;
		expect(dialog.style.width).toBe('420px');
		expect(dialog.style.getPropertyValue('--sidebar-width')).toBe('18rem');
		expect(dialog.style.opacity).toBe('0');
	});

	it('delays NavigationMenu close on mouseleave and cancels if pointer re-enters before timeout', async () => {
		vi.useFakeTimers();
		const { container } = mountVue({
			setup: () => () =>
				h(
					NavigationMenu,
					{ viewport: false },
					{
						default: () => [
							h(NavigationMenuList, null, {
								default: () => [
									h(
										NavigationMenuItem,
										{ value: 'docs' },
										{
											default: () => [
												h(NavigationMenuTrigger, null, { default: () => 'Docs' }),
												h(NavigationMenuContent, { 'data-testid': 'nav-panel' }, { default: () => 'Guides' }),
											],
										},
									),
								],
							}),
						],
					},
				),
		});

		const nav = container.querySelector('nav')!;
		const trigger = container.querySelector('button')!;
		trigger.dispatchEvent(new MouseEvent('mouseenter'));
		await nextTick();
		expect(container.querySelector('[data-testid="nav-panel"]')).toBeTruthy();

		nav.dispatchEvent(new MouseEvent('mouseleave'));
		vi.advanceTimersByTime(80);
		await nextTick();
		expect(container.querySelector('[data-testid="nav-panel"]')).toBeTruthy();

		nav.dispatchEvent(new MouseEvent('mouseenter'));
		vi.advanceTimersByTime(200);
		await nextTick();
		expect(container.querySelector('[data-testid="nav-panel"]')).toBeTruthy();

		nav.dispatchEvent(new MouseEvent('mouseleave'));
		vi.advanceTimersByTime(200);
		await nextTick();
		expect(container.querySelector('[data-testid="nav-panel"]')).toBeNull();
	});

	it('tracks separate start/end scroll states and disables inactive MessageScrollerButton', async () => {
		vi.stubGlobal(
			'ResizeObserver',
			class {
				observe() {}
				unobserve() {}
				disconnect() {}
			},
		);

		const { container } = mountVue({
			setup: () => () =>
				h(MessageScrollerProvider, null, {
					default: () => [
						h(MessageScroller, null, {
							default: () => [
								h(MessageScrollerViewport, null, {
									default: () => [h(MessageScrollerContent, null, { default: () => 'Messages' })],
								}),
								h(MessageScrollerButton, { direction: 'start' }),
								h(MessageScrollerButton, { direction: 'end' }),
							],
						}),
					],
				}),
		});
		await nextTick();

		const viewport = container.querySelector<HTMLElement>('[data-slot="message-scroller-viewport"]')!;
		const startBtn = container.querySelector<HTMLButtonElement>('[data-direction="start"]')!;
		const endBtn = container.querySelector<HTMLButtonElement>('[data-direction="end"]')!;

		let scrollTopValue = 0;
		Object.defineProperty(viewport, 'clientHeight', { configurable: true, get: () => 200 });
		Object.defineProperty(viewport, 'scrollHeight', { configurable: true, get: () => 1000 });
		Object.defineProperty(viewport, 'scrollTop', {
			configurable: true,
			get: () => scrollTopValue,
			set: (v: number) => {
				scrollTopValue = v;
			},
		});

		// At top: start is inactive & disabled, end is active
		viewport.dispatchEvent(new Event('scroll'));
		await nextTick();
		expect(startBtn.getAttribute('data-active')).toBe('false');
		expect(startBtn.disabled).toBe(true);
		expect(startBtn.tabIndex).toBe(-1);
		expect(startBtn.getAttribute('aria-hidden')).toBe('true');

		expect(endBtn.getAttribute('data-active')).toBe('true');
		expect(endBtn.disabled).toBe(false);
		expect(endBtn.getAttribute('aria-hidden')).toBeNull();

		// At bottom: start is active, end is inactive & disabled
		scrollTopValue = 800;
		viewport.dispatchEvent(new Event('scroll'));
		await nextTick();
		expect(startBtn.getAttribute('data-active')).toBe('true');
		expect(startBtn.disabled).toBe(false);
		expect(startBtn.getAttribute('aria-hidden')).toBeNull();

		expect(endBtn.getAttribute('data-active')).toBe('false');
		expect(endBtn.disabled).toBe(true);
		expect(endBtn.tabIndex).toBe(-1);
		expect(endBtn.getAttribute('aria-hidden')).toBe('true');
	});

	it('computes Resizable panel sizes from startSizes without clamp drift', async () => {
		const { container } = mountVue({
			setup: () => () =>
				h(
					ResizablePanelGroup,
					{ direction: 'horizontal' },
					{
						default: () => [h(ResizablePanel, null, { default: () => 'Left' }), h(ResizableHandle), h(ResizablePanel, null, { default: () => 'Right' })],
					},
				),
		});
		await nextTick();

		const group = container.querySelector<HTMLElement>('[data-slot="resizable-panel-group"]')!;
		const handle = container.querySelector<HTMLElement>('[data-slot="resizable-handle"]')!;
		const panels = container.querySelectorAll<HTMLElement>('[data-slot="resizable-panel"]');
		vi.spyOn(group, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 200, 100));

		// Start at 50/50, drag far past min clamp (-160px = -80%), then back to -120px (-60% still past min clamp)
		handle.dispatchEvent(createPointerEvent('pointerdown', { clientX: 100 }));
		window.dispatchEvent(createPointerEvent('pointermove', { clientX: -60 }));
		await nextTick();
		expect(panels[0].style.flex).toContain('10%');

		// Dragging slightly right while still beyond clamp should stay clamped at 10% (no drift!)
		window.dispatchEvent(createPointerEvent('pointermove', { clientX: -20 }));
		await nextTick();
		expect(panels[0].style.flex).toContain('10%');

		// Returning to startCoord restores exact 50%
		window.dispatchEvent(createPointerEvent('pointermove', { clientX: 100 }));
		await nextTick();
		expect(panels[0].style.flex).toContain('50%');

		window.dispatchEvent(createPointerEvent('pointerup'));
	});

	it('supports ArrowLeft/ArrowRight/ArrowUp/ArrowDown keyboard navigation on Calendar day buttons', async () => {
		const { container } = mountVue({
			setup: () => () => h(Calendar, { defaultMonth: new Date(2024, 1, 1) }),
		});
		await nextTick();

		const findDay = (date: Date) =>
			Array.from(container.querySelectorAll<HTMLButtonElement>('button[data-day]')).find((btn) => btn.getAttribute('data-day') === date.toLocaleDateString())!;

		const feb10 = findDay(new Date(2024, 1, 10));
		feb10.focus();

		feb10.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
		await nextTick();
		expect(document.activeElement).toBe(findDay(new Date(2024, 1, 11)));

		(document.activeElement as HTMLElement).dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
		await nextTick();
		expect(document.activeElement).toBe(findDay(new Date(2024, 1, 18)));

		(document.activeElement as HTMLElement).dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true }));
		await nextTick();
		expect(document.activeElement).toBe(findDay(new Date(2024, 1, 17)));

		(document.activeElement as HTMLElement).dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true, cancelable: true }));
		await nextTick();
		expect(document.activeElement).toBe(findDay(new Date(2024, 1, 10)));
	});

	it('binds SidebarRail class from styles and preserves caller classes', async () => {
		const { container } = mountVue({
			setup: () => () =>
				h(SidebarProvider, null, {
					default: () => [h(Sidebar, null, { default: () => [h(SidebarRail, { class: 'custom-rail' })] })],
				}),
		});
		await nextTick();

		const rail = container.querySelector<HTMLButtonElement>('[data-slot="sidebar-rail"]')!;
		expect(rail).toBeTruthy();
		expect(rail.className).toContain('custom-rail');
	});
});
