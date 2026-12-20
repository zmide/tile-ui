import {
	cloneVNode,
	computed,
	defineComponent,
	h,
	inject,
	nextTick,
	onBeforeUnmount,
	provide,
	ref,
	useId,
	watch,
	Teleport,
	type ComputedRef,
	type InjectionKey,
	type PropType,
} from 'vue';
import { drawerStyleKeys, getDrawerState, getDrawerTranslateStyle } from '@tile-ui/core';
import type { DrawerDirection } from '@tile-ui/core';
import { usePortalContainer, type PortalContainer } from '../portal';
import styles from '@tile-ui/styles/scss/components/drawer.module.scss';

interface DrawerContextValue {
	open: boolean;
	setOpen: (open: boolean) => void;
	close: () => void;
	direction: DrawerDirection;
	modal: boolean;
	titleId: string;
	descriptionId: string;
}

type DrawerContext = ComputedRef<DrawerContextValue>;

const DrawerContextKey: InjectionKey<DrawerContext> = Symbol('tile-drawer');

const BODY_SCROLL_LOCK_KEY = Symbol.for('tile-ui:body-scroll-lock');

interface BodyScrollLockState {
	count: number;
	previousOverflow: string;
}

function getBodyScrollLockState(): BodyScrollLockState {
	const globalRecord = globalThis as Record<symbol, BodyScrollLockState | undefined>;
	let state = globalRecord[BODY_SCROLL_LOCK_KEY];
	if (!state) {
		state = { count: 0, previousOverflow: '' };
		globalRecord[BODY_SCROLL_LOCK_KEY] = state;
	}
	return state;
}

function acquireBodyScrollLock(): () => void {
	if (typeof document === 'undefined') {
		return () => {};
	}
	const state = getBodyScrollLockState();
	if (state.count === 0) {
		state.previousOverflow = document.body.style.overflow;
		document.body.style.overflow = 'hidden';
	}
	state.count += 1;
	let released = false;
	return () => {
		if (released) {
			return;
		}
		released = true;
		state.count = Math.max(0, state.count - 1);
		if (state.count === 0) {
			document.body.style.overflow = state.previousOverflow;
		}
	};
}

function composeEventHandlers(...handlers: Array<unknown>): (event: Event) => void {
	return (event: Event) => {
		for (const handler of handlers) {
			if (!handler) {
				continue;
			}

			const list = Array.isArray(handler) ? handler : [handler];

			for (const item of list) {
				if (typeof item === 'function') {
					item(event);
				}
			}
		}
	};
}

export const Drawer = defineComponent({
	name: 'Drawer',
	props: {
		direction: { type: String as PropType<DrawerDirection>, default: 'right' },
		modal: { type: Boolean, default: true },
		open: { type: Boolean, default: undefined },
		defaultOpen: { type: Boolean, default: false },
	},
	emits: ['update:open'],
	setup(props, { emit, slots }) {
		const internalOpen = ref(props.defaultOpen);
		const isOpen = computed(() => (props.open !== undefined ? props.open : internalOpen.value));
		const baseId = useId();
		const titleId = `${baseId}-title`;
		const descriptionId = `${baseId}-description`;

		function setOpen(next: boolean) {
			if (props.open === undefined) {
				internalOpen.value = next;
			}

			emit('update:open', next);
		}

		function close() {
			setOpen(false);
		}

		const context = computed<DrawerContextValue>(() => ({
			open: isOpen.value,
			setOpen,
			close,
			direction: props.direction,
			modal: props.modal,
			titleId,
			descriptionId,
		}));

		provide(DrawerContextKey, context);

		return () => slots.default?.();
	},
});

export const DrawerTrigger = defineComponent({
	name: 'DrawerTrigger',
	inheritAttrs: false,
	props: {
		asChild: { type: Boolean, default: false },
	},
	setup(props, { slots, attrs }) {
		const contextValue = inject(DrawerContextKey);
		if (!contextValue) {
			throw new Error('DrawerTrigger must be used within <Drawer>.');
		}
		const context: DrawerContext = contextValue;

		function handleOpen() {
			context.value.setOpen(true);
		}

		return () => {
			const children = slots.default?.();
			const attrOnClick = (attrs as Record<string, unknown>).onClick;

			if (props.asChild) {
				const firstChild = Array.isArray(children) ? children[0] : children;

				if (firstChild) {
					return cloneVNode(firstChild, {
						...attrs,
						onClick: composeEventHandlers(attrOnClick, handleOpen),
					});
				}
			}

			return h('button', { type: 'button', ...attrs, onClick: composeEventHandlers(attrOnClick, handleOpen) }, children);
		};
	},
});

export const DrawerClose = defineComponent({
	name: 'DrawerClose',
	inheritAttrs: false,
	props: {
		asChild: { type: Boolean, default: false },
	},
	setup(props, { slots, attrs }) {
		const contextValue = inject(DrawerContextKey);
		if (!contextValue) {
			throw new Error('DrawerClose must be used within <Drawer>.');
		}
		const context: DrawerContext = contextValue;

		function handleClose() {
			context.value.close();
		}

		return () => {
			const children = slots.default?.();
			const attrOnClick = (attrs as Record<string, unknown>).onClick;

			if (props.asChild) {
				const firstChild = Array.isArray(children) ? children[0] : children;

				if (firstChild) {
					return cloneVNode(firstChild, {
						...attrs,
						onClick: composeEventHandlers(attrOnClick, handleClose),
					});
				}
			}

			return h('button', { type: 'button', ...attrs, onClick: composeEventHandlers(attrOnClick, handleClose) }, children);
		};
	},
});

export const DrawerOverlay = defineComponent({
	name: 'DrawerOverlay',
	inheritAttrs: false,
	setup(_props, { slots, attrs }) {
		const contextValue = inject(DrawerContextKey);
		if (!contextValue) {
			throw new Error('DrawerOverlay must be used within <Drawer>.');
		}
		const context: DrawerContext = contextValue;

		return () => {
			if (!context.value.open || !context.value.modal) {
				return null;
			}

			return h(
				'div',
				{
					...attrs,
					'data-state': getDrawerState(context.value.open),
					class: [styles[drawerStyleKeys.overlay], attrs.class],
					onClick: composeEventHandlers((attrs as Record<string, unknown>).onClick, () => context.value.close()),
				},
				slots.default?.(),
			);
		};
	},
});

export const DrawerContent = defineComponent({
	name: 'DrawerContent',
	inheritAttrs: false,
	props: {
		showCloseButton: { type: Boolean, default: true },
		container: { type: Object as PropType<PortalContainer>, default: null },
	},
	setup(props, { slots, attrs }) {
		const portalContainer = usePortalContainer(() => props.container);
		const contextValue = inject(DrawerContextKey);
		if (!contextValue) {
			throw new Error('DrawerContent must be used within <Drawer>.');
		}
		const context: DrawerContext = contextValue;
		const contentRef = ref<HTMLElement | null>(null);
		const isVisible = ref(false);
		let animationFrame = 0;
		let isActive = false;
		let releaseScrollLock: (() => void) | null = null;
		let previouslyFocused: HTMLElement | null = null;

		function cleanupOpenState() {
			if (!isActive) {
				return;
			}
			isActive = false;
			cancelAnimationFrame(animationFrame);
			isVisible.value = false;
			document.removeEventListener('keydown', handleKeyDown);
			releaseScrollLock?.();
			releaseScrollLock = null;
			previouslyFocused?.focus();
			previouslyFocused = null;
		}

		function handleKeyDown(event: KeyboardEvent) {
			if (event.key === 'Escape' && context.value.modal) {
				context.value.close();
				return;
			}

			if (event.key === 'Tab' && context.value.modal) {
				const container = contentRef.value;
				if (!container) {
					return;
				}
				const focusables = Array.from(
					container.querySelectorAll<HTMLElement>(
						'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
					),
				).filter((el) => el.getClientRects().length > 0);
				if (focusables.length === 0) {
					event.preventDefault();
					return;
				}
				const first = focusables[0];
				const last = focusables[focusables.length - 1];
				const active = document.activeElement;

				if (event.shiftKey) {
					if (active === first || active === container || !container.contains(active)) {
						event.preventDefault();
						last.focus();
					}
				} else if (active === last || !container.contains(active)) {
					event.preventDefault();
					first.focus();
				}
			}
		}

		watch(
			() => context.value.open,
			(open) => {
				if (typeof document === 'undefined') {
					return;
				}

				if (open) {
					if (isActive) {
						return;
					}
					isActive = true;
					isVisible.value = false;
					previouslyFocused = document.activeElement as HTMLElement | null;
					if (context.value.modal) {
						releaseScrollLock = acquireBodyScrollLock();
					}
					document.addEventListener('keydown', handleKeyDown);
					animationFrame = requestAnimationFrame(() => {
						isVisible.value = true;
					});
					nextTick(() => {
						contentRef.value?.focus();
					});
				} else {
					cleanupOpenState();
				}
			},
			{ immediate: true },
		);

		onBeforeUnmount(() => {
			if (typeof document === 'undefined') {
				return;
			}
			cleanupOpenState();
		});

		return () => {
			if (!context.value.open) {
				return null;
			}

			const contentChildren: any[] = [h('div', { class: styles[drawerStyleKeys.handle] })];
			const slotChildren = slots.default?.() ?? [];
			for (const child of slotChildren) {
				contentChildren.push(child);
			}

			if (props.showCloseButton) {
				contentChildren.push(
					h(
						'button',
						{
							type: 'button',
							'aria-label': '关闭',
							class: styles[drawerStyleKeys.close],
							onClick: () => context.value.close(),
						},
						[
							h(
								'svg',
								{
									class: styles[drawerStyleKeys.xIcon],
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
								[h('path', { d: 'M18 6 6 18' }), h('path', { d: 'm6 6 12 12' })],
							),
						],
					),
				);
			}

			const userClass = attrs.class;
			const contentAttrs = { ...attrs };
			delete contentAttrs.class;

			return h(Teleport, { to: portalContainer.value }, [
				context.value.modal
					? h('div', {
							'data-state': getDrawerState(context.value.open),
							class: styles[drawerStyleKeys.overlay],
							onClick: () => context.value.close(),
						})
					: null,
				h(
					'div',
					{
						...contentAttrs,
						ref: contentRef,
						role: 'dialog',
						'aria-modal': context.value.modal ? 'true' : 'false',
						'aria-labelledby': context.value.titleId,
						'aria-describedby': context.value.descriptionId,
						tabindex: -1,
						'data-state': getDrawerState(context.value.open),
						'data-direction': context.value.direction,
						style: {
							transform: isVisible.value ? undefined : getDrawerTranslateStyle(context.value.direction),
							opacity: isVisible.value ? undefined : 0,
						},
						class: [styles[drawerStyleKeys.content], userClass],
					},
					contentChildren,
				),
			]);
		};
	},
});

export const DrawerHeader = defineComponent({
	name: 'DrawerHeader',
	setup(_props, { slots, attrs }) {
		return () => h('div', { ...attrs, class: [styles[drawerStyleKeys.header], attrs.class] }, slots.default?.());
	},
});

export const DrawerFooter = defineComponent({
	name: 'DrawerFooter',
	setup(_props, { slots, attrs }) {
		return () => h('div', { ...attrs, class: [styles[drawerStyleKeys.footer], attrs.class] }, slots.default?.());
	},
});

export const DrawerTitle = defineComponent({
	name: 'DrawerTitle',
	setup(_props, { slots, attrs }) {
		const contextValue = inject(DrawerContextKey);
		if (!contextValue) {
			throw new Error('DrawerTitle must be used within <Drawer>.');
		}
		const context: DrawerContext = contextValue;

		return () => h('h2', { ...attrs, id: context.value.titleId, class: [styles[drawerStyleKeys.title], attrs.class] }, slots.default?.());
	},
});

export const DrawerDescription = defineComponent({
	name: 'DrawerDescription',
	setup(_props, { slots, attrs }) {
		const contextValue = inject(DrawerContextKey);
		if (!contextValue) {
			throw new Error('DrawerDescription must be used within <Drawer>.');
		}
		const context: DrawerContext = contextValue;

		return () => h('p', { ...attrs, id: context.value.descriptionId, class: [styles[drawerStyleKeys.description], attrs.class] }, slots.default?.());
	},
});

export default Drawer;
