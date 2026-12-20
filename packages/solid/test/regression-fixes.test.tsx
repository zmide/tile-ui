import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { createSignal } from 'solid-js';
import { render } from 'solid-js/web';
import { createFormStore } from '@tile-ui/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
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
	Dialog,
	DialogContent,
	Form,
	FormControl,
	FormField,
	FormItem,
	FormLabel,
	Input,
	InputOTP,
	InputOTPGroup,
	InputOTPSlot,
	NavigationMenu,
	NavigationMenuContent,
	NavigationMenuItem,
	NavigationMenuList,
	NavigationMenuTrigger,
	Popover,
	PopoverContent,
	PopoverTrigger,
	RadioGroup,
	RadioGroupItem,
	ResizableHandle,
	ResizablePanel,
	ResizablePanelGroup,
	Slider,
	SliderRange,
	SliderThumb,
	SliderTrack,
	ToggleGroup,
	ToggleGroupItem,
} from '../src';

const execFileAsync = promisify(execFile);
const disposers: Array<() => void> = [];

afterEach(() => {
	for (const dispose of disposers.splice(0)) dispose();
	document.body.innerHTML = '';
	document.body.style.cursor = '';
	vi.useRealTimers();
	vi.restoreAllMocks();
});

function mountSolid(view: () => any) {
	const container = document.createElement('div');
	document.body.appendChild(container);
	const dispose = render(view, container);
	disposers.push(dispose);
	return { container, dispose };
}

function pointerEvent(type: string, init: PointerEventInit = {}) {
	const event = new Event(type, { bubbles: true, cancelable: true }) as PointerEvent;
	Object.defineProperties(event, {
		pointerId: { value: init.pointerId ?? 1 },
		clientX: { value: init.clientX ?? 0 },
		clientY: { value: init.clientY ?? 0 },
		button: { value: init.button ?? 0 },
		isPrimary: { value: init.isPrimary ?? true },
	});
	return event;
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

	it('sets FormLabel data-error="true" when field has an error and "false" otherwise', () => {
		const store = createFormStore({ email: '' });
		const { container } = mountSolid(() => (
			<Form form={store}>
				<FormField name="email">
					{({ field }) => (
						<FormItem>
							<FormLabel>Email</FormLabel>
							<FormControl>{(control) => <input {...control} value={String(field.value ?? '')} />}</FormControl>
						</FormItem>
					)}
				</FormField>
			</Form>
		));
		const label = container.querySelector('[data-slot="form-label"]') as HTMLLabelElement;
		expect(label.getAttribute('data-error')).toBe('false');
		store.setError('email', 'Email is required');
		expect(label.getAttribute('data-error')).toBe('true');
		store.clearErrors('email');
		expect(label.getAttribute('data-error')).toBe('false');
	});

	it('keeps loading and broken AvatarImage hidden while AvatarFallback is shown', () => {
		const { container } = mountSolid(() => (
			<Avatar>
				<AvatarImage src="/broken.png" alt="Broken" />
				<AvatarFallback>BR</AvatarFallback>
			</Avatar>
		));
		const img = container.querySelector('img') as HTMLImageElement;
		const fallback = container.querySelector('[data-slot="avatar"] span') as HTMLSpanElement;
		expect(img).not.toBeNull();
		expect(img.hidden).toBe(true);
		expect(fallback.hidden).toBe(false);

		img.dispatchEvent(new Event('error'));
		expect(img.isConnected).toBe(true);
		expect(img.hidden).toBe(true);
		expect(fallback.hidden).toBe(false);

		img.dispatchEvent(new Event('load'));
		expect(img.hidden).toBe(false);
		expect(fallback.hidden).toBe(true);
	});

	it('initializes InputOTP inactive, clears active state on blur outside root, and preserves digits on disallowed input', () => {
		const { container } = mountSolid(() => (
			<>
				<InputOTP mode="numeric" maxLength={4} defaultValue="1234">
					<InputOTPGroup>
						{[0, 1, 2, 3].map((index) => (
							<InputOTPSlot index={index} />
						))}
					</InputOTPGroup>
				</InputOTP>
				<button type="button" data-id="outside">
					Outside
				</button>
			</>
		));
		const slotWrappers = Array.from(container.querySelectorAll<HTMLDivElement>('[data-slot="input-otp-slot"]'));
		const inputs = Array.from(container.querySelectorAll<HTMLInputElement>('[data-slot="input-otp-slot"] input'));
		const outside = container.querySelector<HTMLButtonElement>('[data-id="outside"]')!;

		expect(slotWrappers.every((slot) => slot.dataset.active === 'false')).toBe(true);

		inputs[1].focus();
		expect(slotWrappers[1].dataset.active).toBe('true');

		inputs[1].dispatchEvent(new FocusEvent('blur', { relatedTarget: inputs[2] }));
		inputs[2].focus();
		expect(slotWrappers[2].dataset.active).toBe('true');

		inputs[2].dispatchEvent(new FocusEvent('blur', { relatedTarget: outside }));
		expect(slotWrappers.every((slot) => slot.dataset.active === 'false')).toBe(true);

		inputs[1].focus();
		inputs[1].value = 'a';
		inputs[1].dispatchEvent(new InputEvent('input', { bubbles: true, data: 'a' }));
		expect(inputs.map((slot) => slot.value)).toEqual(['1', '2', '3', '4']);

		inputs[1].value = '';
		inputs[1].dispatchEvent(new InputEvent('input', { bubbles: true, data: '' }));
		expect(inputs.map((slot) => slot.value)).toEqual(['1', '3', '4', '']);
	});

	it('preserves Calendar day button node identity and focus on controlled same-month first selection', () => {
		const [selected, setSelected] = createSignal<Date | undefined>(undefined);
		const { container } = mountSolid(() => (
			<Calendar defaultMonth={new Date(2026, 6, 1)} today={new Date(2026, 6, 1)} selected={selected()} onSelect={(next) => setSelected(next as Date | undefined)} />
		));
		const day15 = container.querySelector<HTMLButtonElement>('[data-day="2026-07-15"]')!;
		day15.focus();
		expect(document.activeElement).toBe(day15);

		day15.click();
		expect(container.querySelector<HTMLButtonElement>('[data-day="2026-07-15"]')).toBe(day15);
		expect(day15.dataset.selected).toBe('true');
		expect(document.activeElement).toBe(day15);
	});

	it('closes hover-opened NavigationMenu after mouseleave delay and cancels on mouseenter or unmount', () => {
		vi.useFakeTimers();
		const changes: Array<string | undefined> = [];
		const { container, dispose } = mountSolid(() => (
			<NavigationMenu onValueChange={(next) => changes.push(next)}>
				<NavigationMenuList>
					<NavigationMenuItem value="docs">
						<NavigationMenuTrigger>Docs</NavigationMenuTrigger>
						<NavigationMenuContent>Docs content</NavigationMenuContent>
					</NavigationMenuItem>
				</NavigationMenuList>
			</NavigationMenu>
		));
		const nav = container.querySelector<HTMLElement>('nav')!;
		const trigger = container.querySelector<HTMLButtonElement>('[data-slot="navigation-menu-trigger"]')!;

		trigger.dispatchEvent(new MouseEvent('mouseenter', { bubbles: false }));
		expect(trigger.getAttribute('aria-expanded')).toBe('true');

		nav.dispatchEvent(new MouseEvent('mouseleave', { bubbles: false }));
		vi.advanceTimersByTime(100);
		expect(trigger.getAttribute('aria-expanded')).toBe('true');

		nav.dispatchEvent(new MouseEvent('mouseenter', { bubbles: false }));
		vi.advanceTimersByTime(300);
		expect(trigger.getAttribute('aria-expanded')).toBe('true');

		nav.dispatchEvent(new MouseEvent('mouseleave', { bubbles: false }));
		vi.advanceTimersByTime(150);
		expect(trigger.getAttribute('aria-expanded')).toBe('false');
		expect(changes).toEqual(['docs', undefined]);

		trigger.dispatchEvent(new MouseEvent('mouseenter', { bubbles: false }));
		nav.dispatchEvent(new MouseEvent('mouseleave', { bubbles: false }));
		dispose();
		disposers.pop();
		vi.runAllTimers();
		expect(changes).toEqual(['docs', undefined, 'docs']);
	});

	it('tracks Resizable pointer drags from pointerdown snapshot so over-dragging past clamp does not jump on reverse', () => {
		const { container } = mountSolid(() => (
			<ResizablePanelGroup>
				<ResizablePanel />
				<ResizableHandle />
				<ResizablePanel />
			</ResizablePanelGroup>
		));
		const group = container.querySelector<HTMLElement>('[data-slot="resizable-panel-group"]')!;
		const handle = container.querySelector<HTMLElement>('[role="separator"]')!;
		const getSizes = () => Array.from(container.querySelectorAll<HTMLElement>('[data-slot="resizable-panel"]'), (panel) => Number.parseFloat(panel.style.flexBasis));
		vi.spyOn(group, 'getBoundingClientRect').mockReturnValue({ width: 200, height: 100 } as DOMRect);
		const captured = new Set<number>();
		Object.defineProperties(handle, {
			setPointerCapture: { configurable: true, value: (id: number) => captured.add(id) },
			hasPointerCapture: { configurable: true, value: (id: number) => captured.has(id) },
			releasePointerCapture: { configurable: true, value: (id: number) => captured.delete(id) },
		});

		handle.dispatchEvent(pointerEvent('pointerdown', { pointerId: 1, clientX: 100 }));
		handle.dispatchEvent(pointerEvent('pointermove', { pointerId: 1, clientX: 300 }));
		expect(getSizes()).toEqual([90, 10]);

		handle.dispatchEvent(pointerEvent('pointermove', { pointerId: 1, clientX: 290 }));
		expect(getSizes()).toEqual([90, 10]);

		handle.dispatchEvent(pointerEvent('pointermove', { pointerId: 1, clientX: 160 }));
		expect(getSizes()).toEqual([80, 20]);
		handle.dispatchEvent(pointerEvent('pointerup', { pointerId: 1 }));
	});

	it('never emits literal "undefined" class names on ToggleGroup, Breadcrumb, or Calendar', () => {
		const { container } = mountSolid(() => (
			<div>
				<ToggleGroup type="single" defaultValue="a">
					<ToggleGroupItem value="a">A</ToggleGroupItem>
					<ToggleGroupItem value="b" variant="outline" size="sm">
						B
					</ToggleGroupItem>
				</ToggleGroup>
				<Breadcrumb>
					<BreadcrumbList>
						<BreadcrumbItem>
							<BreadcrumbLink href="/docs">Docs</BreadcrumbLink>
						</BreadcrumbItem>
						<BreadcrumbSeparator />
						<BreadcrumbItem>
							<BreadcrumbPage>Current</BreadcrumbPage>
						</BreadcrumbItem>
					</BreadcrumbList>
				</Breadcrumb>
				<Calendar defaultMonth={new Date(2026, 6, 1)} today={new Date(2026, 6, 1)} />
			</div>
		));
		const elements = Array.from(container.querySelectorAll('*'));
		expect(elements.length).toBeGreaterThan(0);
		for (const element of elements) {
			const classAttr = element.getAttribute('class') ?? '';
			expect(classAttr.split(/\s+/)).not.toContain('undefined');
		}
	});

	it('hydrates Select, Combobox, Sonner, and Command cleanly under strict Solid dev mode without Hydration Mismatch', async () => {
		const outputRoot = await mkdtemp(path.join(tmpdir(), 'tile-solid-dev-hydration-'));
		const packageRoot = path.resolve(import.meta.dirname, '..');
		const componentRoot = path.resolve(import.meta.dirname, '../src/components');
		const stylesRoot = path.resolve(packageRoot, '../styles/scss');
		const solidServerRoot = path.resolve(packageRoot, 'node_modules/solid-js');
		const solidDevEntry = path.resolve(packageRoot, 'node_modules/solid-js/dist/dev.js');
		const solidWebDevEntry = path.resolve(packageRoot, 'node_modules/solid-js/web/dist/dev.js');
		const coreEntry = path.resolve(packageRoot, '../core/src/index.ts');
		const stylesPackageRoot = path.resolve(packageRoot, '../styles');
		const fixtureSource = `
			import { createSignal } from 'solid-js';
			import { Combobox } from ${JSON.stringify(path.join(componentRoot, 'combobox/combobox.tsx'))};
			import { Command, CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from ${JSON.stringify(path.join(componentRoot, 'command/command.tsx'))};
			import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from ${JSON.stringify(path.join(componentRoot, 'select/select.tsx'))};
			import { Toaster } from ${JSON.stringify(path.join(componentRoot, 'sonner/sonner.tsx'))};

			const items = [
				{ value: 'alpha', label: 'Alpha' },
				{ value: 'beta', label: 'Beta' },
			];

			export function Fixture() {
				const [dialogOpen, setDialogOpen] = createSignal(false);
				return (
					<div data-id="dev-hydration-root">
						<Select defaultValue="alpha" selectedText="Alpha" triggerId="dev-closed-select-trigger" contentId="dev-closed-select-list">
							<SelectTrigger>
								<SelectValue placeholder="Pick" />
							</SelectTrigger>
							<SelectContent>
								<SelectItem value="alpha">Alpha</SelectItem>
								<SelectItem value="beta">Beta</SelectItem>
							</SelectContent>
						</Select>
						<Select defaultValue="beta" triggerId="dev-auto-select-trigger" contentId="dev-auto-select-list">
							<SelectTrigger>
								<SelectValue placeholder="Pick" />
							</SelectTrigger>
							<SelectContent>
								<SelectItem value="alpha">Alpha</SelectItem>
								<SelectItem value="beta">Beta</SelectItem>
							</SelectContent>
						</Select>
						<Select defaultOpen contentId="dev-open-select-list">
							<SelectTrigger>Open Select</SelectTrigger>
							<SelectContent>
								<SelectGroup id="dev-open-group" labelId="dev-open-label">
									<SelectLabel id="dev-open-label">Options</SelectLabel>
									<SelectItem value="one">One</SelectItem>
								</SelectGroup>
							</SelectContent>
						</Select>
						<Combobox items={items} defaultValue="alpha" triggerId="dev-combo-trigger" contentId="dev-combo-list" />
						<Toaster data-id="dev-toaster-root" />
						<Command defaultSearch="alpha" listId="dev-command-list">
							<CommandInput />
							<CommandList>
								<CommandEmpty>No results</CommandEmpty>
								<CommandGroup heading="Items">
									<CommandItem value="alpha">Alpha</CommandItem>
									<CommandItem value="beta">Beta</CommandItem>
								</CommandGroup>
							</CommandList>
						</Command>
						<CommandDialog open={dialogOpen()} onOpenChange={setDialogOpen}>
							<Command>
								<CommandInput />
								<CommandList>
									<CommandEmpty>Empty</CommandEmpty>
									<CommandItem value="cmd">Cmd</CommandItem>
								</CommandList>
							</Command>
						</CommandDialog>
						<span data-id="after-all">Trailing</span>
					</div>
				);
			}
		`;
		const serverEntry = path.join(outputRoot, 'server-entry.tsx');
		const clientEntry = path.join(outputRoot, 'client-entry.tsx');
		const buildScript = path.join(outputRoot, 'build.mjs');
		const viteUrl = pathToFileURL(path.resolve(import.meta.dirname, '../node_modules/vite/dist/node/index.js')).href;
		const solidPluginUrl = pathToFileURL(path.resolve(import.meta.dirname, '../node_modules/vite-plugin-solid/dist/esm/index.mjs')).href;
		await Promise.all([
			writeFile(
				serverEntry,
				`${fixtureSource}\nimport { generateHydrationScript, renderToString } from 'solid-js/web'; export const renderFixture = () => ({ html: renderToString(() => <Fixture />, { renderId: 'devhy-' }), hydrationScript: generateHydrationScript(), renderId: 'devhy-' });`,
			),
			writeFile(
				clientEntry,
				`${fixtureSource}\nimport { hydrate } from 'solid-js/web'; export const hydrateFixture = (container, renderId) => hydrate(() => <Fixture />, container, { renderId });`,
			),
			writeFile(
				buildScript,
				`import { build } from ${JSON.stringify(viteUrl)};
				import solid from ${JSON.stringify(solidPluginUrl)};
				const root = ${JSON.stringify(packageRoot)};
				const css = { preprocessorOptions: { scss: { loadPaths: [${JSON.stringify(stylesRoot)}] } } };
				await build({ root, plugins: [solid({ ssr: true })], logLevel: 'silent', css, resolve: { alias: { 'solid-js': ${JSON.stringify(solidServerRoot)}, '@tile-ui/core': ${JSON.stringify(coreEntry)}, '@tile-ui/styles': ${JSON.stringify(stylesPackageRoot)} } }, ssr: { noExternal: true, resolve: { conditions: ['node'] } }, build: { ssr: ${JSON.stringify(serverEntry)}, outDir: ${JSON.stringify(path.join(outputRoot, 'server'))}, rollupOptions: { output: { entryFileNames: 'fixture.mjs' } } } });
				await build({ root, plugins: [solid({ dev: true, solid: { hydratable: true } })], logLevel: 'silent', css, resolve: { alias: { 'solid-js/web': ${JSON.stringify(solidWebDevEntry)}, 'solid-js': ${JSON.stringify(solidDevEntry)}, '@tile-ui/core': ${JSON.stringify(coreEntry)}, '@tile-ui/styles': ${JSON.stringify(stylesPackageRoot)} }, conditions: ['development', 'browser'] }, build: { outDir: ${JSON.stringify(path.join(outputRoot, 'client'))}, lib: { entry: ${JSON.stringify(clientEntry)}, formats: ['es'], fileName: () => 'fixture.mjs' }, rollupOptions: { output: { inlineDynamicImports: true } } } });`,
			),
		]);
		try {
			try {
				await execFileAsync(process.execPath, [buildScript], { cwd: packageRoot });
			} catch (error) {
				const failure = error as { stderr?: string; stdout?: string };
				throw new Error(failure.stderr || failure.stdout || String(error));
			}
			const serverCode = await readFile(path.join(outputRoot, 'server/fixture.mjs'), 'utf8');
			const server = await import(`data:text/javascript;base64,${Buffer.from(serverCode).toString('base64')}`);
			const fixture = server.renderFixture();
			document.body.innerHTML = `<div id="dev-hydration-app">${fixture.html}</div>`;
			const hydrationCode = fixture.hydrationScript.match(/<script[^>]*>([\s\S]*)<\/script>/)?.[1];
			if (!hydrationCode) throw new Error('Missing Solid hydration script.');
			window.eval(hydrationCode);
			Object.defineProperty(globalThis, '_$HY', { configurable: true, value: (window as typeof window & { _$HY?: unknown })._$HY, writable: true });

			const container = document.querySelector('#dev-hydration-app') as HTMLElement;
			const commandEmpty = container.querySelector('[data-slot="command-empty"]') as HTMLElement;
			const trailing = container.querySelector('[data-id="after-all"]') as HTMLElement;
			expect(commandEmpty).not.toBeNull();
			expect(commandEmpty.hidden).toBe(true);

			const clientCode = await readFile(path.join(outputRoot, 'client/fixture.mjs'), 'utf8');
			expect(clientCode).toContain('Hydration Mismatch');
			const client = await import(`data:text/javascript;base64,${Buffer.from(`const _$HY = globalThis._$HY;\n${clientCode}`).toString('base64')}`);
			expect(() => {
				const dispose = client.hydrateFixture(container, fixture.renderId);
				disposers.push(dispose);
			}).not.toThrow();
			(window as typeof window & { _$HY: { fe(): void } })._$HY.fe();
			await Promise.resolve();
			await Promise.resolve();

			expect(container.querySelector('[data-slot="command-empty"]')).toBe(commandEmpty);
			expect(commandEmpty.hidden).toBe(true);
			expect(container.querySelector('#dev-auto-select-trigger [data-slot="select-value"]')?.textContent).toBe('Beta');
			expect(container.querySelector('[data-id="after-all"]')).toBe(trailing);
			expect(document.querySelectorAll('#dev-open-select-list')).toHaveLength(1);
			expect(document.querySelectorAll('[data-slot="toaster"]')).toHaveLength(6);
		} finally {
			delete (globalThis as typeof globalThis & { _$HY?: unknown })._$HY;
			await rm(outputRoot, { recursive: true, force: true });
		}
	}, 30_000);
});
