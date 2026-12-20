import { createApp, defineComponent, h, nextTick, ref } from 'vue';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
	Button,
	Combobox,
	CommandDialog,
	Dialog,
	DialogContent,
	DialogTrigger,
	HoverCard,
	HoverCardContent,
	HoverCardTrigger,
	Input,
	InputOTP,
	InputOTPGroup,
	InputOTPSlot,
	Popover,
	PopoverContent,
	PopoverTrigger,
	Textarea,
	ToggleGroup,
	ToggleGroupItem,
} from '../src';
import { useClickOutside, useKeyPress, useMediaQuery } from '../src/composables';

const apps: Array<ReturnType<typeof createApp>> = [];

afterEach(() => {
	for (const app of apps.splice(0)) app.unmount();
	document.body.innerHTML = '';
	document.body.style.overflow = '';
	vi.useRealTimers();
	vi.restoreAllMocks();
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
});
