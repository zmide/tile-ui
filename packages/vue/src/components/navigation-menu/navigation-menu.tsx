import {
	cloneVNode,
	computed,
	defineComponent,
	h,
	inject,
	mergeProps,
	nextTick,
	onBeforeUnmount,
	onMounted,
	provide,
	ref,
	watch,
	Teleport,
	type ComputedRef,
	type InjectionKey,
	type Ref,
} from 'vue';
import { getNavigationMenuActiveState, getNavigationMenuNextIndex, getNavigationMenuState, navigationMenuStyleKeys } from '@tile-ui/core';
import styles from '@tile-ui/styles/scss/components/navigation-menu.module.scss';

interface NavigationMenuContextValue {
	activeValue: string | undefined;
	setActiveValue: (value: string | undefined) => void;
	cancelClose: () => void;
	viewportEnabled: boolean;
	viewportRef: Ref<HTMLDivElement | null>;
	setIndicatorRect: (rect: { left: number; width: number } | null) => void;
	indicatorRect: { left: number; width: number } | null;
}

type NavigationMenuContext = ComputedRef<NavigationMenuContextValue>;

const NavigationMenuContextKey: InjectionKey<NavigationMenuContext> = Symbol('tile-navigation-menu');

interface NavigationMenuItemContextValue {
	value: string;
	isActive: boolean;
	triggerRef: Ref<HTMLButtonElement | null>;
}

type NavigationMenuItemContext = ComputedRef<NavigationMenuItemContextValue>;

const NavigationMenuItemContextKey: InjectionKey<NavigationMenuItemContext> = Symbol('tile-navigation-menu-item');

function useNavigationMenuContext(): NavigationMenuContext {
	const context = inject(NavigationMenuContextKey);
	if (!context) {
		throw new Error('NavigationMenu 子组件必须位于 <NavigationMenu> 内部。');
	}
	return context;
}

function useNavigationMenuItemContext(): NavigationMenuItemContext {
	const context = inject(NavigationMenuItemContextKey);
	if (!context) {
		throw new Error('NavigationMenu 触发器/内容必须位于 <NavigationMenuItem> 内部。');
	}
	return context;
}

function navigationMenuChevronIcon(state: 'open' | 'closed') {
	return h(
		'svg',
		{
			class: styles[navigationMenuStyleKeys.chevron],
			'data-state': state,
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
		[h('path', { d: 'm6 9 6 6 6-6' })],
	);
}

export const NavigationMenu = defineComponent({
	name: 'NavigationMenu',
	inheritAttrs: false,
	props: {
		viewport: { type: Boolean, default: true },
		value: { type: String, default: undefined },
		defaultValue: { type: String, default: undefined },
	},
	emits: ['update:value'],
	setup(props, { emit, slots, attrs }) {
		const internalValue = ref(props.defaultValue);
		const activeValue = computed(() => (props.value !== undefined ? props.value : internalValue.value));
		const rootRef = ref<HTMLElement | null>(null);
		const viewportRef = ref<HTMLDivElement | null>(null);
		const indicatorRect = ref<{ left: number; width: number } | null>(null);
		let disposeDocListeners: (() => void) | null = null;
		let closeTimer: ReturnType<typeof setTimeout> | null = null;

		function cancelClose() {
			if (closeTimer !== null) {
				clearTimeout(closeTimer);
				closeTimer = null;
			}
		}

		function scheduleClose() {
			cancelClose();
			closeTimer = setTimeout(() => {
				closeTimer = null;
				setActiveValue(undefined);
			}, 150);
		}

		function setActiveValue(next: string | undefined) {
			cancelClose();
			if (props.value === undefined) {
				internalValue.value = next;
			}
			emit('update:value', next);
		}

		function setIndicatorRect(next: { left: number; width: number } | null) {
			indicatorRect.value = next;
		}

		function cleanupDocListeners() {
			disposeDocListeners?.();
			disposeDocListeners = null;
		}

		watch(
			activeValue,
			(next) => {
				cleanupDocListeners();
				if (next === undefined) {
					indicatorRect.value = null;
					return;
				}
				if (typeof document === 'undefined') {
					return;
				}
				const handlePointerDown = (event: PointerEvent) => {
					const target = event.target as Node | null;
					if (!target || rootRef.value?.contains(target)) {
						return;
					}
					setActiveValue(undefined);
				};
				const handleKeyDown = (event: KeyboardEvent) => {
					if (event.key === 'Escape') {
						setActiveValue(undefined);
					}
				};
				document.addEventListener('pointerdown', handlePointerDown);
				document.addEventListener('keydown', handleKeyDown);
				disposeDocListeners = () => {
					document.removeEventListener('pointerdown', handlePointerDown);
					document.removeEventListener('keydown', handleKeyDown);
				};
			},
			{ immediate: true },
		);

		onBeforeUnmount(() => {
			cancelClose();
			cleanupDocListeners();
		});

		const context = computed<NavigationMenuContextValue>(() => ({
			activeValue: activeValue.value,
			setActiveValue,
			cancelClose,
			viewportEnabled: props.viewport,
			viewportRef,
			setIndicatorRect,
			indicatorRect: indicatorRect.value,
		}));

		provide(NavigationMenuContextKey, context);

		return () =>
			h(
				'nav',
				mergeProps(attrs, {
					ref: rootRef,
					'data-viewport': props.viewport,
					class: styles[navigationMenuStyleKeys.root],
					onMouseenter: () => {
						cancelClose();
					},
					onMouseleave: (event: MouseEvent) => {
						if (!event.defaultPrevented && activeValue.value !== undefined) {
							scheduleClose();
						}
					},
				}),
				[...(slots.default?.() ?? []), props.viewport ? h(NavigationMenuViewport) : null],
			);
	},
});

export const NavigationMenuList = defineComponent({
	name: 'NavigationMenuList',
	inheritAttrs: false,
	setup(_props, { slots, attrs }) {
		function handleKeydown(event: KeyboardEvent) {
			if (event.defaultPrevented) {
				return;
			}
			const isNext = event.key === 'ArrowRight';
			const isPrev = event.key === 'ArrowLeft';
			const isHome = event.key === 'Home';
			const isEnd = event.key === 'End';
			if (!isNext && !isPrev && !isHome && !isEnd) {
				return;
			}

			const root = event.currentTarget as HTMLElement;
			const triggers = Array.from(root.querySelectorAll<HTMLButtonElement>('button')).filter((button) => !button.disabled);
			if (triggers.length === 0) {
				return;
			}

			const currentIndex = triggers.indexOf(document.activeElement as HTMLButtonElement);
			let nextIndex: number;
			if (isHome) {
				nextIndex = 0;
			} else if (isEnd) {
				nextIndex = triggers.length - 1;
			} else {
				const direction = isNext ? 1 : -1;
				nextIndex = getNavigationMenuNextIndex(currentIndex, triggers.length, direction);
			}

			triggers[nextIndex]?.focus();
			event.preventDefault();
		}

		return () => h('ul', mergeProps(attrs, { onKeydown: handleKeydown, class: styles[navigationMenuStyleKeys.list] }), slots.default?.());
	},
});

export const NavigationMenuItem = defineComponent({
	name: 'NavigationMenuItem',
	props: {
		value: { type: String, required: true },
	},
	setup(props, { slots, attrs }) {
		const context = useNavigationMenuContext();
		const triggerRef = ref<HTMLButtonElement | null>(null);
		const isActive = computed(() => context.value.activeValue === props.value);

		const itemContext = computed<NavigationMenuItemContextValue>(() => ({ value: props.value, isActive: isActive.value, triggerRef }));

		provide(NavigationMenuItemContextKey, itemContext);

		return () => h('li', { ...attrs, class: [styles[navigationMenuStyleKeys.item], attrs.class] }, slots.default?.());
	},
});

export const NavigationMenuTrigger = defineComponent({
	name: 'NavigationMenuTrigger',
	inheritAttrs: false,
	setup(_props, { slots, attrs }) {
		const context = useNavigationMenuContext();
		const item = useNavigationMenuItemContext();

		function isTriggerDisabled() {
			return attrs.disabled === '' || attrs.disabled === true || attrs.disabled === 'true';
		}

		function handleClick(event: MouseEvent) {
			if (event.defaultPrevented || isTriggerDisabled()) {
				return;
			}
			context.value.setActiveValue(item.value.isActive ? undefined : item.value.value);
		}

		function handleMouseEnter(event: MouseEvent) {
			if (event.defaultPrevented || isTriggerDisabled()) {
				return;
			}
			context.value.setActiveValue(item.value.value);
		}

		onMounted(() => {
			if (item.value.isActive) {
				nextTick(() => {
					const trigger = item.value.triggerRef.value;
					if (!trigger) {
						return;
					}
					const root = trigger.closest('nav');
					const rootRect = root?.getBoundingClientRect();
					const triggerRect = trigger.getBoundingClientRect();
					if (!rootRect) {
						return;
					}
					context.value.setIndicatorRect({ left: triggerRect.left - rootRect.left, width: triggerRect.width });
				});
			}
		});

		watch(
			() => item.value.isActive,
			(isActive) => {
				if (isActive) {
					nextTick(() => {
						const trigger = item.value.triggerRef.value;
						if (!trigger) {
							return;
						}
						const root = trigger.closest('nav');
						const rootRect = root?.getBoundingClientRect();
						const triggerRect = trigger.getBoundingClientRect();
						if (!rootRect) {
							return;
						}
						context.value.setIndicatorRect({ left: triggerRect.left - rootRect.left, width: triggerRect.width });
					});
				}
			},
		);

		return () => {
			const state = getNavigationMenuState(item.value.isActive);
			const disabled = isTriggerDisabled();
			return h(
				'button',
				mergeProps(attrs, {
					ref: item.value.triggerRef,
					type: 'button',
					'aria-expanded': item.value.isActive,
					'data-state': state,
					'data-disabled': disabled ? 'true' : undefined,
					class: styles[navigationMenuStyleKeys.trigger],
					onClick: handleClick,
					onMouseenter: handleMouseEnter,
				}),
				[...(slots.default?.() ?? []), navigationMenuChevronIcon(state)],
			);
		};
	},
});

export const NavigationMenuContent = defineComponent({
	name: 'NavigationMenuContent',
	inheritAttrs: false,
	setup(_props, { slots, attrs }) {
		const context = useNavigationMenuContext();
		const item = useNavigationMenuItemContext();

		return () => {
			const isActive = item.value.isActive;
			const content = h(
				'div',
				mergeProps(attrs, {
					'data-state': getNavigationMenuState(isActive),
					'data-viewport': context.value.viewportEnabled,
					class: styles[navigationMenuStyleKeys.content],
					onMouseenter: () => context.value.cancelClose(),
				}),
				slots.default?.(),
			);

			if (!context.value.viewportEnabled) {
				return isActive ? content : null;
			}

			if (!context.value.viewportRef.value) {
				return null;
			}

			return isActive ? h(Teleport, { to: context.value.viewportRef.value }, [content]) : null;
		};
	},
});

export const NavigationMenuViewport = defineComponent({
	name: 'NavigationMenuViewport',
	inheritAttrs: false,
	setup(_props, { slots, attrs }) {
		const context = useNavigationMenuContext();

		return () =>
			h(
				'div',
				mergeProps(attrs, {
					'data-state': getNavigationMenuState(context.value.activeValue !== undefined),
					class: styles[navigationMenuStyleKeys.viewport],
					onMouseenter: () => context.value.cancelClose(),
				}),
				[h('div', { ref: context.value.viewportRef, class: styles[navigationMenuStyleKeys.viewportInner] }, slots.default?.())],
			);
	},
});

export const NavigationMenuIndicator = defineComponent({
	name: 'NavigationMenuIndicator',
	inheritAttrs: false,
	setup(_props, { attrs }) {
		const context = useNavigationMenuContext();

		return () => {
			const visible = context.value.indicatorRect !== null;
			const indicatorStyle = context.value.indicatorRect ? { left: `${context.value.indicatorRect.left}px`, width: `${context.value.indicatorRect.width}px` } : undefined;

			return h(
				'div',
				mergeProps(attrs, {
					'data-state': visible ? 'visible' : 'hidden',
					class: styles[navigationMenuStyleKeys.indicator],
					style: indicatorStyle,
				}),
				[h('div', { class: styles[navigationMenuStyleKeys.indicatorArrow] })],
			);
		};
	},
});

export const NavigationMenuLink = defineComponent({
	name: 'NavigationMenuLink',
	inheritAttrs: false,
	props: {
		active: { type: Boolean, default: false },
		asChild: { type: Boolean, default: false },
	},
	setup(props, { slots, attrs }) {
		return () => {
			const linkProps = mergeProps(attrs, {
				'data-active': getNavigationMenuActiveState(props.active),
				class: styles[navigationMenuStyleKeys.link],
			});

			if (props.asChild) {
				const child = slots.default?.()[0];
				if (child) {
					return cloneVNode(child, linkProps);
				}
			}

			return h('a', linkProps, slots.default?.());
		};
	},
});

export default NavigationMenu;
