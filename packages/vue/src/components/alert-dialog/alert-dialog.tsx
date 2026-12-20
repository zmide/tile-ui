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
import type { ButtonSize, ButtonVariant } from '@tile-ui/core';
import { alertDialogStyleKeys, getAlertDialogState } from '@tile-ui/core';
import type { AlertDialogSize } from '@tile-ui/core';
import { Button } from '../button';
import { usePortalContainer, type PortalContainer } from '../portal';
import styles from '@tile-ui/styles/scss/components/alert-dialog.module.scss';

interface AlertDialogContextValue {
	open: boolean;
	setOpen: (open: boolean) => void;
	close: () => void;
	titleId: string;
	descriptionId: string;
}

type AlertDialogContext = ComputedRef<AlertDialogContextValue>;

const AlertDialogContextKey: InjectionKey<AlertDialogContext> = Symbol('tile-alert-dialog');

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

export const AlertDialog = defineComponent({
	name: 'AlertDialog',
	props: {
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

		const context = computed<AlertDialogContextValue>(() => ({
			open: isOpen.value,
			setOpen,
			close,
			titleId,
			descriptionId,
		}));

		provide(AlertDialogContextKey, context);

		return () => slots.default?.();
	},
});

export const AlertDialogTrigger = defineComponent({
	name: 'AlertDialogTrigger',
	inheritAttrs: false,
	props: {
		asChild: { type: Boolean, default: false },
	},
	setup(props, { slots, attrs }) {
		const contextValue = inject(AlertDialogContextKey);
		if (!contextValue) {
			throw new Error('AlertDialogTrigger must be used within <AlertDialog>.');
		}
		const context: AlertDialogContext = contextValue;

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

export const AlertDialogOverlay = defineComponent({
	name: 'AlertDialogOverlay',
	inheritAttrs: false,
	setup(_props, { slots, attrs }) {
		const contextValue = inject(AlertDialogContextKey);
		if (!contextValue) {
			throw new Error('AlertDialogOverlay must be used within <AlertDialog>.');
		}
		const context: AlertDialogContext = contextValue;

		return () => {
			if (!context.value.open) {
				return null;
			}

			return h(
				'div',
				{
					...attrs,
					'data-state': getAlertDialogState(context.value.open),
					class: [styles[alertDialogStyleKeys.overlay], attrs.class],
					onClick: composeEventHandlers((attrs as Record<string, unknown>).onClick, () => context.value.close()),
				},
				slots.default?.(),
			);
		};
	},
});

export const AlertDialogContent = defineComponent({
	name: 'AlertDialogContent',
	inheritAttrs: false,
	props: {
		size: {
			type: String as PropType<AlertDialogSize>,
			default: 'default',
		},
		container: { type: Object as PropType<PortalContainer>, default: null },
	},
	setup(props, { slots, attrs }) {
		const portalContainer = usePortalContainer(() => props.container);
		const contextValue = inject(AlertDialogContextKey);
		if (!contextValue) {
			throw new Error('AlertDialogContent must be used within <AlertDialog>.');
		}
		const context: AlertDialogContext = contextValue;
		const contentRef = ref<HTMLElement | null>(null);
		let isActive = false;
		let releaseScrollLock: (() => void) | null = null;
		let previouslyFocused: HTMLElement | null = null;

		function cleanupOpenState() {
			if (!isActive) {
				return;
			}
			isActive = false;
			document.removeEventListener('keydown', handleKeyDown);
			releaseScrollLock?.();
			releaseScrollLock = null;
			previouslyFocused?.focus();
			previouslyFocused = null;
		}

		function handleKeyDown(event: KeyboardEvent) {
			if (event.key === 'Escape') {
				context.value.close();
				return;
			}

			if (event.key === 'Tab') {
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
					previouslyFocused = document.activeElement as HTMLElement | null;
					releaseScrollLock = acquireBodyScrollLock();
					document.addEventListener('keydown', handleKeyDown);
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

			const userClass = attrs.class;
			const contentAttrs = { ...attrs };
			delete contentAttrs.class;

			return h(Teleport, { to: portalContainer.value }, [
				h('div', {
					'data-state': getAlertDialogState(context.value.open),
					class: styles[alertDialogStyleKeys.overlay],
					onClick: () => context.value.close(),
				}),
				h(
					'div',
					{
						...contentAttrs,
						ref: contentRef,
						role: 'alertdialog',
						'aria-modal': 'true',
						'aria-labelledby': context.value.titleId,
						'aria-describedby': context.value.descriptionId,
						tabindex: -1,
						'data-state': getAlertDialogState(context.value.open),
						'data-size': props.size,
						class: [styles[alertDialogStyleKeys.content], userClass],
					},
					slots.default?.(),
				),
			]);
		};
	},
});

export const AlertDialogHeader = defineComponent({
	name: 'AlertDialogHeader',
	setup(_props, { slots, attrs }) {
		return () => h('div', { ...attrs, class: [styles[alertDialogStyleKeys.header], attrs.class] }, slots.default?.());
	},
});

export const AlertDialogFooter = defineComponent({
	name: 'AlertDialogFooter',
	setup(_props, { slots, attrs }) {
		return () => h('div', { ...attrs, class: [styles[alertDialogStyleKeys.footer], attrs.class] }, slots.default?.());
	},
});

export const AlertDialogTitle = defineComponent({
	name: 'AlertDialogTitle',
	setup(_props, { slots, attrs }) {
		const contextValue = inject(AlertDialogContextKey);
		if (!contextValue) {
			throw new Error('AlertDialogTitle must be used within <AlertDialog>.');
		}
		const context: AlertDialogContext = contextValue;

		return () => h('h2', { ...attrs, id: context.value.titleId, class: [styles[alertDialogStyleKeys.title], attrs.class] }, slots.default?.());
	},
});

export const AlertDialogDescription = defineComponent({
	name: 'AlertDialogDescription',
	setup(_props, { slots, attrs }) {
		const contextValue = inject(AlertDialogContextKey);
		if (!contextValue) {
			throw new Error('AlertDialogDescription must be used within <AlertDialog>.');
		}
		const context: AlertDialogContext = contextValue;

		return () => h('p', { ...attrs, id: context.value.descriptionId, class: [styles[alertDialogStyleKeys.description], attrs.class] }, slots.default?.());
	},
});

export const AlertDialogAction = defineComponent({
	name: 'AlertDialogAction',
	inheritAttrs: false,
	props: {
		variant: {
			type: String as PropType<ButtonVariant>,
			default: 'default',
		},
		size: {
			type: String as PropType<ButtonSize>,
			default: 'default',
		},
	},
	setup(props, { slots, attrs }) {
		const contextValue = inject(AlertDialogContextKey);
		if (!contextValue) {
			throw new Error('AlertDialogAction must be used within <AlertDialog>.');
		}
		const context: AlertDialogContext = contextValue;

		function handleAction() {
			context.value.close();
		}

		return () =>
			h(
				Button,
				{
					...attrs,
					type: 'button',
					variant: props.variant,
					size: props.size,
					onClick: composeEventHandlers((attrs as Record<string, unknown>).onClick, handleAction),
				},
				{ default: () => slots.default?.() },
			);
	},
});

export const AlertDialogCancel = defineComponent({
	name: 'AlertDialogCancel',
	inheritAttrs: false,
	props: {
		variant: {
			type: String as PropType<ButtonVariant>,
			default: 'outline',
		},
		size: {
			type: String as PropType<ButtonSize>,
			default: 'default',
		},
	},
	setup(props, { slots, attrs }) {
		const contextValue = inject(AlertDialogContextKey);
		if (!contextValue) {
			throw new Error('AlertDialogCancel must be used within <AlertDialog>.');
		}
		const context: AlertDialogContext = contextValue;

		function handleCancel() {
			context.value.close();
		}

		return () =>
			h(
				Button,
				{
					...attrs,
					type: 'button',
					variant: props.variant,
					size: props.size,
					onClick: composeEventHandlers((attrs as Record<string, unknown>).onClick, handleCancel),
				},
				{ default: () => slots.default?.() },
			);
	},
});

export default AlertDialog;
