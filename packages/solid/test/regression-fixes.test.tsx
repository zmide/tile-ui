import { createSignal } from 'solid-js';
import { render } from 'solid-js/web';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
	Avatar,
	AvatarFallback,
	Button,
	Dialog,
	DialogContent,
	Input,
	InputOTP,
	InputOTPGroup,
	InputOTPSlot,
	Popover,
	PopoverContent,
	PopoverTrigger,
	RadioGroup,
	RadioGroupItem,
	Slider,
	SliderRange,
	SliderThumb,
	SliderTrack,
	ToggleGroup,
	ToggleGroupItem,
} from '../src';

const disposers: Array<() => void> = [];

afterEach(() => {
	for (const dispose of disposers.splice(0)) dispose();
	document.body.innerHTML = '';
	vi.useRealTimers();
});

function mountSolid(view: () => any) {
	const container = document.createElement('div');
	document.body.appendChild(container);
	const dispose = render(view, container);
	disposers.push(dispose);
	return { container, dispose };
}

describe('Solid layout, style, and logic regression fixes', () => {
	it('renders an arc spinner path with aria-hidden on loading Button', () => {
		const { container } = mountSolid(() => <Button loading>Saving</Button>);
		const svg = container.querySelector('button svg');
		expect(svg?.getAttribute('aria-hidden')).toBe('true');
		expect(svg?.querySelector('path')).not.toBeNull();
		expect(svg?.querySelector('circle')).toBeNull();
	});

	it('merges consumer aria-invalid and aria-describedby on Input', () => {
		const { container } = mountSolid(() => (
			<div>
				<Input id="field-a" error="Required" aria-describedby="custom-a" />
				<Input id="field-b" helperText="Helpful" aria-invalid="true" aria-describedby="custom-b" />
			</div>
		));
		const [inputA, inputB] = Array.from(container.querySelectorAll('input'));
		expect(inputA.getAttribute('aria-invalid')).toBe('true');
		expect(inputA.getAttribute('aria-describedby')).toBe('custom-a field-a-error');
		expect(inputB.getAttribute('aria-invalid')).toBe('true');
		expect(inputB.getAttribute('aria-describedby')).toBe('custom-b field-b-helper');
	});

	it('forwards consumer refs alongside internal refs across interactive primitives', () => {
		let avatarEl: HTMLSpanElement | undefined;
		let dialogEl: HTMLDivElement | undefined;
		let otpInputEl: HTMLInputElement | undefined;
		let radioEl: HTMLInputElement | undefined;
		let sliderEl: HTMLDivElement | undefined;
		let toggleEl: HTMLButtonElement | undefined;

		mountSolid(() => (
			<div>
				<Avatar
					ref={(el) => {
						avatarEl = el;
					}}>
					<AvatarFallback>AB</AvatarFallback>
				</Avatar>
				<Dialog open>
					<DialogContent
						ref={(el) => {
							dialogEl = el;
						}}>
						Body
					</DialogContent>
				</Dialog>
				<InputOTP maxLength={2}>
					<InputOTPGroup>
						<InputOTPSlot
							index={0}
							inputProps={{
								ref: (el) => {
									otpInputEl = el;
								},
							}}
						/>
						<InputOTPSlot index={1} />
					</InputOTPGroup>
				</InputOTP>
				<RadioGroup defaultValue="a">
					<RadioGroupItem
						value="a"
						ref={(el) => {
							radioEl = el;
						}}>
						A
					</RadioGroupItem>
				</RadioGroup>
				<Slider
					defaultValue={50}
					ref={(el) => {
						sliderEl = el;
					}}>
					<SliderTrack>
						<SliderRange />
					</SliderTrack>
					<SliderThumb />
				</Slider>
				<ToggleGroup type="single" defaultValue="one">
					<ToggleGroupItem
						value="one"
						ref={(el) => {
							toggleEl = el;
						}}>
						One
					</ToggleGroupItem>
				</ToggleGroup>
			</div>
		));

		expect(avatarEl?.tagName).toBe('SPAN');
		expect(dialogEl?.getAttribute('role')).toBe('dialog');
		expect(otpInputEl?.tagName).toBe('INPUT');
		expect(radioEl?.type).toBe('radio');
		expect(sliderEl?.getAttribute('data-slot')).toBe('slider');
		expect(toggleEl?.tagName).toBe('BUTTON');
	});

	it('cancels pending Popover pointer-outside focus-restore timeout on unmount', async () => {
		vi.useFakeTimers();
		const [open, setOpen] = createSignal(true);
		const { container, dispose } = mountSolid(() => (
			<Popover open={open()} onOpenChange={setOpen}>
				<PopoverTrigger>Open</PopoverTrigger>
				<PopoverContent>Inside</PopoverContent>
			</Popover>
		));
		await Promise.resolve();
		const trigger = container.querySelector('button')!;
		const focusSpy = vi.spyOn(trigger, 'focus');

		const outside = document.createElement('div');
		document.body.appendChild(outside);
		outside.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
		expect(open()).toBe(false);

		dispose();
		disposers.pop();
		vi.runAllTimers();
		expect(focusSpy).not.toHaveBeenCalled();
	});
});
