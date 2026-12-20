import {
	cloneVNode,
	computed,
	defineComponent,
	h,
	inject,
	mergeProps,
	onBeforeUnmount,
	onMounted,
	provide,
	ref,
	useId,
	watch,
	type InjectionKey,
	type PropType,
	type Ref,
	Teleport,
} from 'vue';
import { getTooltipPosition, getTooltipState, tooltipStyleKeys, TOOLTIP_CLOSE_DELAY_MS } from '@tile-ui/core';
import type { TooltipSide } from '@tile-ui/core';
import { usePortalContainer, type PortalContainer } from '../portal';
import styles from '@tile-ui/styles/scss/components/tooltip.module.scss';

interface TooltipContextValue {
	open: Ref<boolean>;
	triggerRef: Ref<HTMLElement | null>;
	contentId: string;
	setOpen: (open: boolean) => void;
	scheduleOpen: () => void;
	scheduleClose: () => void;
	clearTimers: () => void;
}

const TooltipContextKey: InjectionKey<TooltipContextValue> = Symbol('tile-tooltip');

const TooltipProviderContextKey: InjectionKey<Ref<number>> = Symbol('tile-tooltip-provider');

function resolveHtmlElement(el: unknown): HTMLElement | null {
	if (!el) return null;
	if (typeof HTMLElement !== 'undefined' && el instanceof HTMLElement) return el;
	if (typeof el === 'object' && '$el' in el) {
		const inner = (el as { $el?: unknown }).$el;
		if (typeof HTMLElement !== 'undefined' && inner instanceof HTMLElement) return inner;
	}
	return null;
}

export const TooltipProvider = defineComponent({
	name: 'TooltipProvider',
	props: {
		delayDuration: { type: Number, default: 0 },
	},
	setup(props, { slots }) {
		const delayDuration = computed(() => props.delayDuration);
		provide(TooltipProviderContextKey, delayDuration);

		return () => slots.default?.();
	},
});

export const Tooltip = defineComponent({
	name: 'Tooltip',
	props: {
		open: { type: Boolean, default: undefined },
		defaultOpen: { type: Boolean, default: false },
	},
	emits: ['update:open'],
	setup(props, { emit, slots }) {
		const provider = inject(TooltipProviderContextKey, undefined);
		const internalOpen = ref(props.defaultOpen);
		const isOpen = computed(() => (props.open !== undefined ? props.open : internalOpen.value));
		const triggerRef = ref<HTMLElement | null>(null);
		const contentId = `tile-tooltip-${useId()}`;
		let openTimer: ReturnType<typeof setTimeout> | null = null;
		let closeTimer: ReturnType<typeof setTimeout> | null = null;

		function setOpen(next: boolean) {
			if (props.open === undefined) {
				internalOpen.value = next;
			}
			emit('update:open', next);
		}

		function clearTimers() {
			if (openTimer) {
				clearTimeout(openTimer);
				openTimer = null;
			}
			if (closeTimer) {
				clearTimeout(closeTimer);
				closeTimer = null;
			}
		}

		function scheduleOpen() {
			clearTimers();
			openTimer = setTimeout(() => {
				openTimer = null;
				setOpen(true);
			}, provider?.value ?? 0);
		}

		function scheduleClose() {
			clearTimers();
			closeTimer = setTimeout(() => {
				closeTimer = null;
				setOpen(false);
			}, TOOLTIP_CLOSE_DELAY_MS);
		}

		onBeforeUnmount(clearTimers);

		provide(TooltipContextKey, { open: isOpen, triggerRef, contentId, setOpen, scheduleOpen, scheduleClose, clearTimers });

		return () => h('div', { class: styles[tooltipStyleKeys.root] }, slots.default?.());
	},
});

export const TooltipTrigger = defineComponent({
	name: 'TooltipTrigger',
	inheritAttrs: false,
	props: {
		asChild: { type: Boolean, default: false },
	},
	setup(props, { slots, attrs }) {
		const contextValue = inject(TooltipContextKey);
		if (!contextValue) {
			throw new Error('TooltipTrigger must be used within <Tooltip>.');
		}
		const context: TooltipContextValue = contextValue;

		function handleMouseenter(event: MouseEvent) {
			if (!event.defaultPrevented) {
				context.scheduleOpen();
			}
		}

		function handleMouseleave(event: MouseEvent) {
			if (!event.defaultPrevented) {
				context.scheduleClose();
			}
		}

		function handleFocus(event: FocusEvent) {
			if (!event.defaultPrevented) {
				context.scheduleOpen();
			}
		}

		function handleBlur(event: FocusEvent) {
			if (!event.defaultPrevented) {
				context.clearTimers();
				context.setOpen(false);
			}
		}

		function handleKeydown(event: KeyboardEvent) {
			if (event.key === 'Escape') {
				context.clearTimers();
				context.setOpen(false);
			}
		}

		function setRef(el: unknown) {
			context.triggerRef.value = resolveHtmlElement(el);
		}

		const triggerProps = computed(() => ({
			ref: setRef,
			'data-state': getTooltipState(context.open.value),
			'aria-describedby': context.open.value ? context.contentId : undefined,
			onMouseenter: handleMouseenter,
			onMouseleave: handleMouseleave,
			onFocus: handleFocus,
			onBlur: handleBlur,
			onKeydown: handleKeydown,
		}));

		return () => {
			const child = slots.default?.()[0];

			if (props.asChild && child) {
				return cloneVNode(child, mergeProps(attrs, triggerProps.value));
			}

			return h('button', mergeProps(attrs, triggerProps.value, { type: 'button', class: styles[tooltipStyleKeys.trigger] }), slots.default?.());
		};
	},
});

export const TooltipContent = defineComponent({
	name: 'TooltipContent',
	inheritAttrs: false,
	props: {
		side: { type: String as PropType<TooltipSide>, default: 'top' },
		sideOffset: { type: Number, default: 0 },
		container: { type: Object as PropType<PortalContainer>, default: null },
	},
	setup(props, { slots, attrs }) {
		const portalContainer = usePortalContainer(() => props.container);
		const contextValue = inject(TooltipContextKey);
		if (!contextValue) {
			throw new Error('TooltipContent must be used within <Tooltip>.');
		}
		const context: TooltipContextValue = contextValue;

		const contentRef = ref<HTMLElement | null>(null);
		const position = ref<{ top: number; left: number } | null>(null);

		function handlePointerenter(event: PointerEvent) {
			if (!event.defaultPrevented) {
				context.clearTimers();
				context.setOpen(true);
			}
		}

		function handlePointerleave(event: PointerEvent) {
			if (!event.defaultPrevented) {
				context.scheduleClose();
			}
		}

		function updatePosition() {
			const trigger = context.triggerRef.value;
			const content = contentRef.value;
			if (!trigger || !content) {
				return;
			}

			const triggerRect = trigger.getBoundingClientRect();
			const contentSize = { width: content.offsetWidth, height: content.offsetHeight };
			const viewport = { width: window.innerWidth, height: window.innerHeight };
			position.value = getTooltipPosition({ triggerRect, contentSize, side: props.side, sideOffset: props.sideOffset, viewport });
		}

		function addListeners() {
			window.addEventListener('resize', updatePosition);
			document.addEventListener('scroll', updatePosition, true);
		}

		function removeListeners() {
			window.removeEventListener('resize', updatePosition);
			document.removeEventListener('scroll', updatePosition, true);
		}

		onMounted(() => {
			if (context.open.value) {
				addListeners();
				updatePosition();
			}
		});

		watch(
			() => context.open.value,
			(open) => {
				if (open) {
					addListeners();
					updatePosition();
				} else {
					removeListeners();
				}
			},
			{ flush: 'post' },
		);

		watch(
			() => [props.side, props.sideOffset],
			() => {
				if (context.open.value) {
					updatePosition();
				}
			},
		);

		onBeforeUnmount(() => {
			removeListeners();
		});

		return () => {
			const open = context.open.value;
			const children = [...(slots.default?.() ?? []), h('span', { class: styles[tooltipStyleKeys.arrow], 'aria-hidden': 'true' })];

			return h(Teleport, { to: portalContainer.value }, [
				h(
					'div',
					mergeProps(attrs, {
						ref: contentRef,
						id: context.contentId,
						role: 'tooltip',
						'data-state': getTooltipState(open),
						'data-side': props.side,
						class: styles[tooltipStyleKeys.content],
						style: position.value ? { top: `${position.value.top}px`, left: `${position.value.left}px` } : undefined,
						onPointerenter: handlePointerenter,
						onPointerleave: handlePointerleave,
					}),
					children,
				),
			]);
		};
	},
});

export default Tooltip;
