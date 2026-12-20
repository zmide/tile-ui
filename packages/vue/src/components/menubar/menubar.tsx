import {
	computed,
	defineComponent,
	h,
	inject,
	mergeProps,
	onBeforeUnmount,
	onMounted,
	provide,
	ref,
	shallowRef,
	useId,
	watch,
	Teleport,
	type ComputedRef,
	type InjectionKey,
	type PropType,
	type Ref,
} from 'vue';
import { getMenubarCheckState, getMenubarPosition, getMenubarState, menubarStyleKeys } from '@tile-ui/core';
import type { MenubarAlign, MenubarSide } from '@tile-ui/core';
import { PortalProvider, usePortalContainer, type PortalContainer } from '../portal';
import styles from '@tile-ui/styles/scss/components/menubar.module.scss';

interface MenubarMenuEntry {
	value: ComputedRef<string>;
	triggerRef: Ref<HTMLElement | null>;
}

interface MenubarContextValue {
	activeValue: string | undefined;
	setActiveValue: (value: string | undefined) => void;
	registerMenu: (entry: MenubarMenuEntry) => void;
	unregisterMenu: (entry: MenubarMenuEntry) => void;
	navigateMenu: (currentValue: string, direction: 1 | -1, openNext: boolean) => void;
}

type MenubarContext = ComputedRef<MenubarContextValue>;

const MenubarContextKey: InjectionKey<MenubarContext> = Symbol('tile-menubar');

interface MenubarMenuContextValue {
	value: string;
	open: boolean;
	triggerRef: Ref<HTMLElement | null>;
	contentId: string;
	setOpen: (open: boolean) => void;
}

type MenubarMenuContext = ComputedRef<MenubarMenuContextValue>;

const MenubarMenuContextKey: InjectionKey<MenubarMenuContext> = Symbol('tile-menubar-menu');

interface MenubarContentContextValue {
	itemsRef: Ref<HTMLElement[]>;
	close: () => void;
	highlightItem: (element: HTMLElement) => void;
}

type MenubarContentContext = ComputedRef<MenubarContentContextValue>;

const MenubarContentContextKey: InjectionKey<MenubarContentContext> = Symbol('tile-menubar-content');

interface MenubarSubContextValue {
	open: boolean;
	setOpen: (open: boolean) => void;
	triggerRef: Ref<HTMLElement | null>;
}

type MenubarSubContext = ComputedRef<MenubarSubContextValue>;

const MenubarSubContextKey: InjectionKey<MenubarSubContext> = Symbol('tile-menubar-sub');

interface MenubarRadioGroupContextValue {
	value: string | undefined;
	setValue: (value: string) => void;
}

type MenubarRadioGroupContext = ComputedRef<MenubarRadioGroupContextValue>;

const MenubarRadioGroupContextKey: InjectionKey<MenubarRadioGroupContext> = Symbol('tile-menubar-radio-group');

function menubarCheckIcon() {
	return h(
		'svg',
		{
			class: styles[menubarStyleKeys.checkIcon],
			xmlns: 'http://www.w3.org/2000/svg',
			width: '16',
			height: '16',
			viewBox: '0 0 24 24',
			fill: 'none',
			stroke: 'currentColor',
			'stroke-width': '2',
			'stroke-linecap': 'round',
			'stroke-linejoin': 'round',
			'aria-hidden': 'true',
		},
		[h('path', { d: 'M20 6 9 17l-5-5' })],
	);
}

function menubarRadioIcon() {
	return h(
		'svg',
		{
			class: styles[menubarStyleKeys.radioIcon],
			xmlns: 'http://www.w3.org/2000/svg',
			width: '16',
			height: '16',
			viewBox: '0 0 24 24',
			fill: 'currentColor',
			'aria-hidden': 'true',
		},
		[h('circle', { cx: '12', cy: '12', r: '6' })],
	);
}

function menubarChevronIcon() {
	return h(
		'svg',
		{
			class: styles[menubarStyleKeys.chevron],
			xmlns: 'http://www.w3.org/2000/svg',
			width: '16',
			height: '16',
			viewBox: '0 0 24 24',
			fill: 'none',
			stroke: 'currentColor',
			'stroke-width': '2',
			'stroke-linecap': 'round',
			'stroke-linejoin': 'round',
			'aria-hidden': 'true',
		},
		[h('path', { d: 'm9 18 6-6-6-6' })],
	);
}

function useMenubarContext(): MenubarContext {
	const context = inject(MenubarContextKey);
	if (!context) {
		throw new Error('Menubar 子组件必须位于 <Menubar> 内部。');
	}
	return context;
}

function useMenubarMenuContext(): MenubarMenuContext {
	const context = inject(MenubarMenuContextKey);
	if (!context) {
		throw new Error('Menubar 菜单子组件必须位于 <MenubarMenu> 内部。');
	}
	return context;
}

function useMenubarContentContext(): MenubarContentContext {
	const context = inject(MenubarContentContextKey);
	if (!context) {
		throw new Error('Menubar 菜单项必须位于 <MenubarContent> 或 <MenubarSubContent> 内部。');
	}
	return context;
}

function useMenubarSubContext(): MenubarSubContext {
	const context = inject(MenubarSubContextKey);
	if (!context) {
		throw new Error('Menubar 子菜单组件必须位于 <MenubarSub> 内部。');
	}
	return context;
}

function useMenubarRadioGroupContext(): MenubarRadioGroupContext {
	const context = inject(MenubarRadioGroupContextKey);
	if (!context) {
		throw new Error('MenubarRadioItem 必须位于 <MenubarRadioGroup> 内部。');
	}
	return context;
}

export const Menubar = defineComponent({
	name: 'Menubar',
	props: {
		value: { type: String, default: undefined },
		defaultValue: { type: String, default: undefined },
	},
	emits: ['update:value'],
	setup(props, { emit, slots, attrs }) {
		const internalValue = ref(props.defaultValue);
		const activeValue = computed(() => (props.value !== undefined ? props.value : internalValue.value));
		const menus = shallowRef<MenubarMenuEntry[]>([]);

		function setActiveValue(next: string | undefined) {
			if (props.value === undefined) {
				internalValue.value = next;
			}
			emit('update:value', next);
		}

		function registerMenu(entry: MenubarMenuEntry) {
			if (!menus.value.includes(entry)) {
				menus.value = [...menus.value, entry];
			}
		}

		function unregisterMenu(entry: MenubarMenuEntry) {
			menus.value = menus.value.filter((item) => item !== entry);
		}

		function getOrderedEnabledMenus(): MenubarMenuEntry[] {
			return menus.value
				.filter((entry) => {
					const trigger = entry.triggerRef.value;
					if (!trigger) {
						return true;
					}
					return trigger.getAttribute('data-disabled') !== 'true' && !(trigger as HTMLButtonElement).disabled;
				})
				.sort((a, b) => {
					const elA = a.triggerRef.value;
					const elB = b.triggerRef.value;
					if (!elA || !elB || elA === elB) {
						return 0;
					}
					const pos = elA.compareDocumentPosition(elB);
					return pos & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
				});
		}

		function navigateMenu(currentValue: string, direction: 1 | -1, openNext: boolean) {
			const enabled = getOrderedEnabledMenus();
			if (enabled.length <= 1) {
				return;
			}
			const currentIndex = enabled.findIndex((entry) => entry.value.value === currentValue);
			const nextIndex = currentIndex < 0 ? 0 : (currentIndex + direction + enabled.length) % enabled.length;
			const nextEntry = enabled[nextIndex];
			if (!nextEntry) {
				return;
			}
			nextEntry.triggerRef.value?.focus();
			if (openNext) {
				setActiveValue(nextEntry.value.value);
			}
		}

		const context = computed<MenubarContextValue>(() => ({
			activeValue: activeValue.value,
			setActiveValue,
			registerMenu,
			unregisterMenu,
			navigateMenu,
		}));

		provide(MenubarContextKey, context);

		return () => h('div', { ...attrs, role: 'menubar', class: [styles[menubarStyleKeys.root], attrs.class] }, slots.default?.());
	},
});

export const MenubarPortal = defineComponent({
	name: 'MenubarPortal',
	props: {
		container: { type: Object as PropType<PortalContainer>, default: null },
	},
	setup(props, { slots }) {
		return () => h(PortalProvider, { container: props.container }, slots);
	},
});

export const MenubarMenu = defineComponent({
	name: 'MenubarMenu',
	props: {
		value: { type: String, required: true },
	},
	setup(props, { slots }) {
		const context = useMenubarContext();
		const triggerRef = ref<HTMLElement | null>(null);
		const contentId = `tile-menubar-${useId()}`;
		const open = computed(() => context.value.activeValue === props.value);

		const entry: MenubarMenuEntry = {
			value: computed(() => props.value),
			triggerRef,
		};
		context.value.registerMenu(entry);
		onBeforeUnmount(() => {
			context.value.unregisterMenu(entry);
		});

		function setOpen(next: boolean) {
			context.value.setActiveValue(next ? props.value : undefined);
		}

		const menuContext = computed<MenubarMenuContextValue>(() => ({
			value: props.value,
			open: open.value,
			triggerRef,
			contentId,
			setOpen,
		}));

		provide(MenubarMenuContextKey, menuContext);

		return () => h('div', { class: styles[menubarStyleKeys.menu] }, slots.default?.());
	},
});

export const MenubarTrigger = defineComponent({
	name: 'MenubarTrigger',
	inheritAttrs: false,
	props: {
		disabled: { type: Boolean, default: false },
	},
	setup(props, { slots, attrs }) {
		const menubar = useMenubarContext();
		const context = useMenubarMenuContext();

		function handleClick(event: MouseEvent) {
			if (event.defaultPrevented || props.disabled) {
				return;
			}
			context.value.setOpen(!context.value.open);
		}

		function handleKeyDown(event: KeyboardEvent) {
			if (event.defaultPrevented || props.disabled) {
				return;
			}
			if (event.key === 'ArrowRight') {
				event.preventDefault();
				menubar.value.navigateMenu(context.value.value, 1, menubar.value.activeValue !== undefined);
				return;
			}
			if (event.key === 'ArrowLeft') {
				event.preventDefault();
				menubar.value.navigateMenu(context.value.value, -1, menubar.value.activeValue !== undefined);
				return;
			}
			if (event.key === 'Enter' || event.key === ' ' || event.key === 'ArrowDown' || event.key === 'ArrowUp') {
				event.preventDefault();
				context.value.setOpen(true);
			}
		}

		return () =>
			h(
				'button',
				mergeProps(attrs, {
					ref: context.value.triggerRef,
					type: 'button',
					role: 'menuitem',
					'aria-haspopup': 'menu',
					'aria-expanded': context.value.open,
					'aria-controls': context.value.contentId,
					'data-state': getMenubarState(context.value.open),
					'data-disabled': props.disabled,
					class: styles[menubarStyleKeys.trigger],
					onClick: handleClick,
					onKeydown: handleKeyDown,
				}),
				slots.default?.(),
			);
	},
});

function createMenubarContentBase({ isSub = false }: { isSub?: boolean } = {}) {
	interface ContentContext {
		value?: string;
		open: boolean;
		setOpen: (open: boolean) => void;
		triggerRef: Ref<HTMLElement | null>;
		contentId?: string;
	}

	return defineComponent({
		name: isSub ? 'MenubarSubContent' : 'MenubarContent',
		inheritAttrs: false,
		props: {
			side: { type: String as PropType<MenubarSide>, default: 'bottom' },
			align: { type: String as PropType<MenubarAlign>, default: 'start' },
			sideOffset: { type: Number, default: 8 },
			alignOffset: { type: Number, default: -4 },
			container: { type: Object as PropType<PortalContainer>, default: null },
		},
		setup(props, { slots, attrs }) {
			const portalContainer = usePortalContainer(() => props.container);
			const menubar = isSub ? null : useMenubarContext();
			const context = (isSub ? useMenubarSubContext() : useMenubarMenuContext()) as ComputedRef<ContentContext>;
			const contentRef = ref<HTMLElement | null>(null);
			const itemsRef = ref<HTMLElement[]>([]);
			const position = ref<{ top: number; left: number } | null>(null);

			function highlightItem(element: HTMLElement) {
				if (element.getAttribute('data-highlighted') === 'true') {
					return;
				}
				itemsRef.value.forEach((item) => item.removeAttribute('data-highlighted'));
				element.setAttribute('data-highlighted', 'true');
			}

			const contentContext = computed<MenubarContentContextValue>(() => ({
				itemsRef,
				close: () => {
					context.value.setOpen(false);
					context.value.triggerRef.value?.focus();
				},
				highlightItem,
			}));

			provide(MenubarContentContextKey, contentContext);

			let disposeDocListeners: (() => void) | null = null;
			let focusTimer: ReturnType<typeof setTimeout> | null = null;

			function clearFocusTimer() {
				if (focusTimer !== null) {
					clearTimeout(focusTimer);
					focusTimer = null;
				}
			}

			function updatePosition() {
				const trigger = context.value.triggerRef.value;
				const content = contentRef.value;
				if (!trigger || !content) {
					return;
				}
				const triggerRect = trigger.getBoundingClientRect();
				const contentSize = { width: content.offsetWidth, height: content.offsetHeight };
				const viewport = { width: window.innerWidth, height: window.innerHeight };
				position.value = getMenubarPosition({
					triggerRect,
					contentSize,
					side: props.side,
					align: props.align,
					sideOffset: props.sideOffset,
					alignOffset: props.alignOffset,
					viewport,
				});
			}

			function highlightFirst() {
				const items = itemsRef.value.filter((item) => item.getAttribute('data-disabled') !== 'true');
				itemsRef.value.forEach((item) => item.removeAttribute('data-highlighted'));
				const target = items[0] ?? contentRef.value;
				if (!target) {
					return;
				}
				if (target !== contentRef.value) {
					target.setAttribute('data-highlighted', 'true');
				}
				target.focus();
			}

			function focusFirstItemWhenVisible() {
				clearFocusTimer();
				const deadline = Date.now() + 300;
				const tryFocus = () => {
					focusTimer = null;
					if (!context.value.open) {
						return;
					}
					const target = itemsRef.value.find((item) => item.getAttribute('data-disabled') !== 'true') ?? contentRef.value;
					if (target && getComputedStyle(target).visibility !== 'hidden') {
						highlightFirst();
						return;
					}
					if (Date.now() < deadline) {
						focusTimer = setTimeout(tryFocus, 20);
					}
				};
				tryFocus();
			}

			function handleOpen() {
				handleClose();
				updatePosition();
				focusFirstItemWhenVisible();
				window.addEventListener('resize', updatePosition);
				document.addEventListener('scroll', updatePosition, true);

				function handlePointerDown(event: PointerEvent) {
					const target = event.target as Node | null;
					const content = contentRef.value;
					const trigger = context.value.triggerRef.value;
					if (!target) {
						return;
					}
					if (content && content.contains(target)) {
						return;
					}
					if (trigger && trigger.contains(target)) {
						return;
					}
					context.value.setOpen(false);
				}

				document.addEventListener('pointerdown', handlePointerDown);
				disposeDocListeners = () => document.removeEventListener('pointerdown', handlePointerDown);
			}

			function handleClose() {
				clearFocusTimer();
				window.removeEventListener('resize', updatePosition);
				document.removeEventListener('scroll', updatePosition, true);
				disposeDocListeners?.();
				disposeDocListeners = null;
			}

			onMounted(() => {
				if (context.value.open) {
					handleOpen();
				}
			});

			watch(
				() => context.value.open,
				(open) => {
					if (open) {
						handleOpen();
					} else {
						handleClose();
					}
				},
				{ flush: 'post' },
			);

			watch(
				() => [props.side, props.align, props.sideOffset, props.alignOffset],
				() => {
					if (context.value.open) {
						updatePosition();
					}
				},
			);

			onBeforeUnmount(handleClose);

			function handleKeyDown(event: KeyboardEvent) {
				if (event.defaultPrevented) {
					return;
				}
				const items = itemsRef.value.filter((item) => item.getAttribute('data-disabled') !== 'true');

				if (event.key === 'Escape' || (isSub && event.key === 'ArrowLeft')) {
					event.preventDefault();
					context.value.setOpen(false);
					context.value.triggerRef.value?.focus();
					return;
				}

				if (!isSub && menubar && context.value.value !== undefined) {
					if (event.key === 'ArrowRight') {
						event.preventDefault();
						menubar.value.navigateMenu(context.value.value, 1, true);
						return;
					}
					if (event.key === 'ArrowLeft') {
						event.preventDefault();
						menubar.value.navigateMenu(context.value.value, -1, true);
						return;
					}
				}

				if (items.length === 0) {
					return;
				}

				const currentIndex = items.findIndex((item) => item.getAttribute('data-highlighted') === 'true');

				const highlight = (next: number) => {
					items.forEach((item) => item.removeAttribute('data-highlighted'));
					items[next].setAttribute('data-highlighted', 'true');
					items[next].focus();
				};

				switch (event.key) {
					case 'ArrowDown':
						event.preventDefault();
						highlight(currentIndex < 0 ? 0 : (currentIndex + 1) % items.length);
						break;
					case 'ArrowUp':
						event.preventDefault();
						highlight(currentIndex < 0 ? items.length - 1 : (currentIndex - 1 + items.length) % items.length);
						break;
					case 'Home':
						event.preventDefault();
						highlight(0);
						break;
					case 'End':
						event.preventDefault();
						highlight(items.length - 1);
						break;
					case 'Enter':
					case ' ':
						event.preventDefault();
						(currentIndex >= 0 ? items[currentIndex] : items[0]).click();
						break;
				}
			}

			return () => {
				const open = context.value.open;

				return h(Teleport, { to: portalContainer.value }, [
					h(
						'div',
						mergeProps(attrs, {
							ref: contentRef,
							id: isSub ? undefined : context.value.contentId,
							role: 'menu',
							tabindex: -1,
							'data-state': getMenubarState(open),
							'data-side': props.side,
							'data-align': props.align,
							class: styles[isSub ? menubarStyleKeys.subContent : menubarStyleKeys.content],
							style: position.value ? { top: `${position.value.top}px`, left: `${position.value.left}px` } : undefined,
							onKeydown: handleKeyDown,
						}),
						slots.default?.(),
					),
				]);
			};
		},
	});
}

export const MenubarContent = createMenubarContentBase({ isSub: false });
export const MenubarSubContent = createMenubarContentBase({ isSub: true });

export const MenubarGroup = defineComponent({
	name: 'MenubarGroup',
	setup(_props, { slots, attrs }) {
		return () => h('div', { ...attrs, role: 'group', class: [styles[menubarStyleKeys.group], attrs.class] }, slots.default?.());
	},
});

export const MenubarLabel = defineComponent({
	name: 'MenubarLabel',
	inheritAttrs: false,
	props: {
		inset: { type: Boolean, default: false },
	},
	setup(props, { slots, attrs }) {
		return () => h('div', { ...attrs, 'data-inset': props.inset, class: [styles[menubarStyleKeys.label], attrs.class] }, slots.default?.());
	},
});

export const MenubarSeparator = defineComponent({
	name: 'MenubarSeparator',
	setup(_props, { attrs }) {
		return () => h('div', { ...attrs, role: 'separator', class: [styles[menubarStyleKeys.separator], attrs.class] });
	},
});

export const MenubarShortcut = defineComponent({
	name: 'MenubarShortcut',
	setup(_props, { slots, attrs }) {
		return () => h('span', { ...attrs, class: [styles[menubarStyleKeys.shortcut], attrs.class] }, slots.default?.());
	},
});

export const MenubarItem = defineComponent({
	name: 'MenubarItem',
	inheritAttrs: false,
	props: {
		inset: { type: Boolean, default: false },
		variant: { type: String as PropType<'default' | 'destructive'>, default: 'default' },
		disabled: { type: Boolean, default: false },
	},
	emits: ['select'],
	setup(props, { emit, slots, attrs }) {
		const context = useMenubarContentContext();
		const itemRef = ref<HTMLElement | null>(null);

		onMounted(() => {
			if (itemRef.value) {
				context.value.itemsRef.value.push(itemRef.value);
			}
		});

		onBeforeUnmount(() => {
			context.value.itemsRef.value = context.value.itemsRef.value.filter((item) => item !== itemRef.value);
		});

		function handleClick(event: MouseEvent) {
			if (props.disabled || event.defaultPrevented) {
				return;
			}
			emit('select', event);
			context.value.close();
		}

		function handlePointerMove(event: PointerEvent) {
			if (props.disabled || event.defaultPrevented || !itemRef.value) {
				return;
			}
			context.value.highlightItem(itemRef.value);
		}

		return () =>
			h(
				'div',
				mergeProps(attrs, {
					ref: itemRef,
					role: 'menuitem',
					tabindex: -1,
					'data-inset': props.inset,
					'data-variant': props.variant,
					'data-disabled': props.disabled,
					class: styles[menubarStyleKeys.item],
					onClick: handleClick,
					onPointermove: handlePointerMove,
				}),
				slots.default?.(),
			);
	},
});

export const MenubarCheckboxItem = defineComponent({
	name: 'MenubarCheckboxItem',
	inheritAttrs: false,
	props: {
		checked: { type: Boolean, default: undefined },
		defaultChecked: { type: Boolean, default: false },
		disabled: { type: Boolean, default: false },
	},
	emits: ['update:checked'],
	setup(props, { emit, slots, attrs }) {
		const context = useMenubarContentContext();
		const itemRef = ref<HTMLElement | null>(null);
		const internalChecked = ref(props.defaultChecked);
		const isChecked = computed(() => (props.checked !== undefined ? props.checked : internalChecked.value));

		onMounted(() => {
			if (itemRef.value) {
				context.value.itemsRef.value.push(itemRef.value);
			}
		});

		onBeforeUnmount(() => {
			context.value.itemsRef.value = context.value.itemsRef.value.filter((item) => item !== itemRef.value);
		});

		function handleClick(event: MouseEvent) {
			if (props.disabled || event.defaultPrevented) {
				return;
			}
			const next = !isChecked.value;
			if (props.checked === undefined) {
				internalChecked.value = next;
			}
			emit('update:checked', next);
		}

		function handlePointerMove(event: PointerEvent) {
			if (props.disabled || event.defaultPrevented || !itemRef.value) {
				return;
			}
			context.value.highlightItem(itemRef.value);
		}

		return () =>
			h(
				'div',
				mergeProps(attrs, {
					ref: itemRef,
					role: 'menuitemcheckbox',
					tabindex: -1,
					'aria-checked': isChecked.value,
					'data-checked': getMenubarCheckState(isChecked.value),
					'data-disabled': props.disabled,
					class: styles[menubarStyleKeys.checkboxItem],
					onClick: handleClick,
					onPointermove: handlePointerMove,
				}),
				[h('span', { class: styles[menubarStyleKeys.indicator] }, [isChecked.value ? menubarCheckIcon() : null]), ...(slots.default?.() ?? [])],
			);
	},
});

export const MenubarRadioGroup = defineComponent({
	name: 'MenubarRadioGroup',
	inheritAttrs: false,
	props: {
		value: { type: String, default: undefined },
		defaultValue: { type: String, default: undefined },
	},
	emits: ['update:value'],
	setup(props, { emit, slots, attrs }) {
		const internalValue = ref(props.defaultValue);
		const resolvedValue = computed(() => (props.value !== undefined ? props.value : internalValue.value));

		function setValue(next: string) {
			if (props.value === undefined) {
				internalValue.value = next;
			}
			emit('update:value', next);
		}

		const context = computed<MenubarRadioGroupContextValue>(() => ({ value: resolvedValue.value, setValue }));

		provide(MenubarRadioGroupContextKey, context);

		return () => h('div', { ...attrs, role: 'group', class: [styles[menubarStyleKeys.radioGroup], attrs.class] }, slots.default?.());
	},
});

export const MenubarRadioItem = defineComponent({
	name: 'MenubarRadioItem',
	inheritAttrs: false,
	props: {
		value: { type: String, required: true },
		disabled: { type: Boolean, default: false },
	},
	setup(props, { slots, attrs }) {
		const context = useMenubarContentContext();
		const group = useMenubarRadioGroupContext();
		const itemRef = ref<HTMLElement | null>(null);
		const isChecked = computed(() => group.value.value === props.value);

		onMounted(() => {
			if (itemRef.value) {
				context.value.itemsRef.value.push(itemRef.value);
			}
		});

		onBeforeUnmount(() => {
			context.value.itemsRef.value = context.value.itemsRef.value.filter((item) => item !== itemRef.value);
		});

		function handleClick(event: MouseEvent) {
			if (props.disabled || event.defaultPrevented) {
				return;
			}
			group.value.setValue(props.value);
		}

		function handlePointerMove(event: PointerEvent) {
			if (props.disabled || event.defaultPrevented || !itemRef.value) {
				return;
			}
			context.value.highlightItem(itemRef.value);
		}

		return () =>
			h(
				'div',
				mergeProps(attrs, {
					ref: itemRef,
					role: 'menuitemradio',
					tabindex: -1,
					'aria-checked': isChecked.value,
					'data-checked': getMenubarCheckState(isChecked.value),
					'data-disabled': props.disabled,
					class: styles[menubarStyleKeys.radioItem],
					onClick: handleClick,
					onPointermove: handlePointerMove,
				}),
				[h('span', { class: styles[menubarStyleKeys.indicator] }, [isChecked.value ? menubarRadioIcon() : null]), ...(slots.default?.() ?? [])],
			);
	},
});

export const MenubarSub = defineComponent({
	name: 'MenubarSub',
	props: {
		open: { type: Boolean, default: undefined },
		defaultOpen: { type: Boolean, default: false },
	},
	emits: ['update:open'],
	setup(props, { emit, slots }) {
		const internalOpen = ref(props.defaultOpen);
		const isOpen = computed(() => (props.open !== undefined ? props.open : internalOpen.value));
		const triggerRef = ref<HTMLElement | null>(null);

		function setOpen(next: boolean) {
			if (props.open === undefined) {
				internalOpen.value = next;
			}
			emit('update:open', next);
		}

		const context = computed<MenubarSubContextValue>(() => ({ open: isOpen.value, setOpen, triggerRef }));

		provide(MenubarSubContextKey, context);

		return () => slots.default?.();
	},
});

export const MenubarSubTrigger = defineComponent({
	name: 'MenubarSubTrigger',
	inheritAttrs: false,
	props: {
		inset: { type: Boolean, default: false },
		disabled: { type: Boolean, default: false },
	},
	setup(props, { slots, attrs }) {
		const context = useMenubarContentContext();
		const sub = useMenubarSubContext();
		const itemRef = ref<HTMLElement | null>(null);

		onMounted(() => {
			if (itemRef.value) {
				context.value.itemsRef.value.push(itemRef.value);
			}
		});

		onBeforeUnmount(() => {
			context.value.itemsRef.value = context.value.itemsRef.value.filter((item) => item !== itemRef.value);
		});

		function setRef(el: unknown) {
			itemRef.value = (el as HTMLElement | null) ?? null;
			sub.value.triggerRef.value = itemRef.value;
		}

		function handleMouseEnter() {
			if (props.disabled) {
				return;
			}
			sub.value.setOpen(true);
		}

		function handleClick() {
			if (props.disabled) {
				return;
			}
			sub.value.setOpen(!sub.value.open);
		}

		function handleKeyDown(event: KeyboardEvent) {
			if (props.disabled) {
				return;
			}
			if (event.key === 'ArrowRight' || event.key === 'Enter' || event.key === ' ') {
				event.preventDefault();
				sub.value.setOpen(true);
			}
		}

		function handlePointerMove(event: PointerEvent) {
			if (props.disabled || event.defaultPrevented || !itemRef.value) {
				return;
			}
			context.value.highlightItem(itemRef.value);
		}

		return () =>
			h(
				'div',
				mergeProps(attrs, {
					ref: setRef,
					role: 'menuitem',
					tabindex: -1,
					'aria-haspopup': 'menu',
					'aria-expanded': sub.value.open,
					'data-state': getMenubarState(sub.value.open),
					'data-inset': props.inset,
					'data-disabled': props.disabled,
					class: styles[menubarStyleKeys.subTrigger],
					onMouseenter: handleMouseEnter,
					onPointermove: handlePointerMove,
					onClick: handleClick,
					onKeydown: handleKeyDown,
				}),
				[...(slots.default?.() ?? []), menubarChevronIcon()],
			);
	},
});

export default Menubar;
