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
	watch,
	Teleport,
	type ComputedRef,
	type InjectionKey,
	type PropType,
	type Ref,
} from 'vue';
import { commandStyleKeys, matchCommandItem } from '@tile-ui/core';
import type { CommandFilterFn, CommandGroupDef, CommandItemDef } from '@tile-ui/core';
import { usePortalContainer, type PortalContainer } from '../portal';
import styles from '@tile-ui/styles/scss/components/command.module.scss';

interface CommandContextValue {
	search: string;
	setSearch: (value: string) => void;
	filter?: CommandFilterFn;
	loop: boolean;
	itemsRef: Ref<HTMLElement[]>;
	visibleCount: number;
	reportVisibility: (visible: boolean) => void;
	handleKeyDown: (event: KeyboardEvent) => void;
	highlightItem: (element: HTMLElement) => void;
}

type CommandContext = ComputedRef<CommandContextValue>;

const CommandContextKey: InjectionKey<CommandContext> = Symbol('tile-command');

interface CommandGroupContextValue {
	reportVisibility: (visible: boolean) => void;
}

const CommandGroupContextKey: InjectionKey<CommandGroupContextValue> = Symbol('tile-command-group');

function useCommandContext(): CommandContext {
	const context = inject(CommandContextKey);
	if (!context) {
		throw new Error('Command 子组件必须位于 <Command> 内部。');
	}
	return context;
}

function commandSearchIcon() {
	return h(
		'svg',
		{
			class: styles[commandStyleKeys.inputIcon],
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
		[h('circle', { cx: '11', cy: '11', r: '8' }), h('path', { d: 'm21 21-4.3-4.3' })],
	);
}

export const Command = defineComponent({
	name: 'Command',
	inheritAttrs: false,
	props: {
		items: { type: Array as PropType<CommandItemDef[]>, default: undefined },
		groups: { type: Array as PropType<CommandGroupDef[]>, default: undefined },
		filter: { type: Function as PropType<CommandFilterFn>, default: undefined },
		loop: { type: Boolean, default: true },
	},
	setup(props, { slots, attrs }) {
		const search = ref('');
		const itemsRef = ref<HTMLElement[]>([]);
		const visibleCount = ref(0);

		function setSearch(value: string) {
			search.value = value;
		}

		function reportVisibility(visible: boolean) {
			visibleCount.value = Math.max(0, visibleCount.value + (visible ? 1 : -1));
		}

		function highlightItem(element: HTMLElement) {
			if (element.getAttribute('data-selected') === 'true') {
				return;
			}
			itemsRef.value.forEach((item) => item.removeAttribute('data-selected'));
			element.setAttribute('data-selected', 'true');
		}

		function handleKeyDown(event: KeyboardEvent) {
			if (event.defaultPrevented) {
				return;
			}
			const items = itemsRef.value.filter((item) => !item.hasAttribute('hidden') && item.getAttribute('data-disabled') !== 'true');
			if (items.length === 0) {
				return;
			}

			const currentIndex = items.findIndex((item) => item.getAttribute('data-selected') === 'true');

			const highlight = (next: number) => {
				itemsRef.value.forEach((item) => item.removeAttribute('data-selected'));
				items[next].setAttribute('data-selected', 'true');
				items[next].scrollIntoView?.({ block: 'nearest' });
			};

			const loop = props.loop;
			const nextFrom = (direction: 1 | -1): number => {
				if (currentIndex < 0) {
					return direction === 1 ? 0 : items.length - 1;
				}
				const next = currentIndex + direction;
				if (next < 0) {
					return loop ? items.length - 1 : 0;
				}
				if (next >= items.length) {
					return loop ? 0 : items.length - 1;
				}
				return next;
			};

			switch (event.key) {
				case 'ArrowDown':
					event.preventDefault();
					highlight(nextFrom(1));
					break;
				case 'ArrowUp':
					event.preventDefault();
					highlight(nextFrom(-1));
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
					event.preventDefault();
					(currentIndex >= 0 ? items[currentIndex] : items[0]).click();
					break;
			}
		}

		const context = computed<CommandContextValue>(() => ({
			search: search.value,
			setSearch,
			filter: props.filter,
			loop: props.loop,
			itemsRef,
			visibleCount: visibleCount.value,
			reportVisibility,
			handleKeyDown,
			highlightItem,
		}));

		provide(CommandContextKey, context);

		return () => {
			let content = slots.default?.();

			if (props.groups && props.groups.length > 0) {
				content = props.groups.map((group) =>
					h(CommandGroup, { key: group.value, heading: group.label }, () =>
						group.items.map((item) =>
							h(
								CommandItem,
								{
									key: item.value,
									value: item.value,
									keywords: item.label ? [...(item.keywords ?? []), item.label] : item.keywords,
									disabled: item.disabled,
								},
								() => [item.label ?? item.value, item.shortcut ? h(CommandShortcut, () => [item.shortcut]) : null],
							),
						),
					),
				);
			} else if (props.items && props.items.length > 0) {
				content = props.items.map((item) =>
					h(
						CommandItem,
						{
							key: item.value,
							value: item.value,
							keywords: item.label ? [...(item.keywords ?? []), item.label] : item.keywords,
							disabled: item.disabled,
						},
						() => [item.label ?? item.value, item.shortcut ? h(CommandShortcut, () => [item.shortcut]) : null],
					),
				);
			}

			return h('div', { ...attrs, class: [styles[commandStyleKeys.root], attrs.class] }, content);
		};
	},
});

export const CommandInput = defineComponent({
	name: 'CommandInput',
	inheritAttrs: false,
	props: {
		placeholder: { type: String, default: undefined },
	},
	setup(props, { attrs }) {
		const context = useCommandContext();

		return () =>
			h('div', { class: styles[commandStyleKeys.inputWrapper] }, [
				commandSearchIcon(),
				h(
					'input',
					mergeProps(attrs, {
						placeholder: props.placeholder,
						value: context.value.search,
						onInput: (event: Event) => {
							context.value.setSearch((event.target as HTMLInputElement).value);
						},
						onKeydown: (event: KeyboardEvent) => {
							context.value.handleKeyDown(event);
						},
						class: styles[commandStyleKeys.input],
					}),
				),
			]);
	},
});

export const CommandList = defineComponent({
	name: 'CommandList',
	inheritAttrs: false,
	setup(_props, { slots, attrs }) {
		const context = useCommandContext();

		return () =>
			h('div', mergeProps(attrs, { class: styles[commandStyleKeys.list], onKeydown: (event: KeyboardEvent) => context.value.handleKeyDown(event) }), slots.default?.());
	},
});

export const CommandEmpty = defineComponent({
	name: 'CommandEmpty',
	setup(_props, { slots, attrs }) {
		const context = useCommandContext();
		return () => {
			if (context.value.visibleCount > 0) {
				return null;
			}
			return h('div', { ...attrs, class: [styles[commandStyleKeys.empty], attrs.class] }, slots.default?.());
		};
	},
});

export const CommandGroup = defineComponent({
	name: 'CommandGroup',
	inheritAttrs: false,
	props: {
		heading: { type: String, default: undefined },
	},
	setup(props, { slots, attrs }) {
		const groupVisibleCount = ref(0);

		provide(CommandGroupContextKey, {
			reportVisibility(visible: boolean) {
				groupVisibleCount.value = Math.max(0, groupVisibleCount.value + (visible ? 1 : -1));
			},
		});

		return () =>
			h(
				'div',
				mergeProps(attrs, {
					hidden: groupVisibleCount.value === 0,
					class: styles[commandStyleKeys.group],
				}),
				[
					props.heading ? h('div', { class: styles[commandStyleKeys.groupLabel] }, [props.heading]) : null,
					h('div', { class: styles[commandStyleKeys.groupContent] }, slots.default?.()),
				],
			);
	},
});

export const CommandItem = defineComponent({
	name: 'CommandItem',
	inheritAttrs: false,
	props: {
		value: { type: String, required: true },
		keywords: { type: Array as PropType<string[]>, default: undefined },
		disabled: { type: Boolean, default: false },
	},
	emits: ['select'],
	setup(props, { emit, slots, attrs }) {
		const context = useCommandContext();
		const groupContext = inject(CommandGroupContextKey, null);
		const itemRef = ref<HTMLElement | null>(null);

		const matches = computed(() => {
			if (context.value.filter) {
				return context.value.filter(props.value, context.value.search, props.keywords);
			}
			return matchCommandItem({ value: props.value, keywords: props.keywords }, context.value.search);
		});

		onMounted(() => {
			if (itemRef.value) {
				context.value.itemsRef.value.push(itemRef.value);
			}
		});

		watch(
			matches,
			(visible, wasVisible) => {
				if (visible && !wasVisible) {
					context.value.reportVisibility(true);
					groupContext?.reportVisibility(true);
				} else if (!visible && wasVisible) {
					itemRef.value?.removeAttribute('data-selected');
					context.value.reportVisibility(false);
					groupContext?.reportVisibility(false);
				}
			},
			{ immediate: true },
		);

		onBeforeUnmount(() => {
			context.value.itemsRef.value = context.value.itemsRef.value.filter((item) => item !== itemRef.value);
			if (matches.value) {
				context.value.reportVisibility(false);
				groupContext?.reportVisibility(false);
			}
		});

		function handleClick(event: MouseEvent) {
			if (props.disabled || event.defaultPrevented) {
				return;
			}
			emit('select', props.value);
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
					tabindex: -1,
					hidden: !matches.value,
					'data-disabled': props.disabled,
					class: styles[commandStyleKeys.item],
					onClick: handleClick,
					onPointermove: handlePointerMove,
				}),
				slots.default?.(),
			);
	},
});

export const CommandSeparator = defineComponent({
	name: 'CommandSeparator',
	setup(_props, { attrs }) {
		return () => h('div', { ...attrs, class: [styles[commandStyleKeys.separator], attrs.class] });
	},
});

export const CommandShortcut = defineComponent({
	name: 'CommandShortcut',
	setup(_props, { slots, attrs }) {
		return () => h('span', { ...attrs, class: [styles[commandStyleKeys.shortcut], attrs.class] }, slots.default?.());
	},
});

export const CommandDialog = defineComponent({
	name: 'CommandDialog',
	props: {
		open: { type: Boolean, default: false },
		title: { type: String, default: 'Command Palette' },
		description: { type: String, default: 'Search for a command to run...' },
		showCloseButton: { type: Boolean, default: true },
		container: { type: Object as PropType<PortalContainer>, default: null },
	},
	emits: ['update:open'],
	setup(props, { emit, slots, attrs }) {
		const portalContainer = usePortalContainer(() => props.container);
		function handleOverlayClick() {
			emit('update:open', false);
		}

		function handleCloseClick() {
			emit('update:open', false);
		}

		function handleKeyDown(event: KeyboardEvent) {
			if (event.key === 'Escape') {
				emit('update:open', false);
			}
		}

		let listeningEscape = false;

		function detachEscapeListener() {
			if (!listeningEscape || typeof document === 'undefined') {
				return;
			}
			listeningEscape = false;
			document.removeEventListener('keydown', handleKeyDown);
		}

		watch(
			() => props.open,
			(open) => {
				if (typeof document === 'undefined') {
					return;
				}
				if (open) {
					if (!listeningEscape) {
						listeningEscape = true;
						document.addEventListener('keydown', handleKeyDown);
					}
				} else {
					detachEscapeListener();
				}
			},
			{ immediate: true },
		);

		onBeforeUnmount(detachEscapeListener);

		return () => {
			if (!props.open) {
				return null;
			}

			const dialogChildren = [
				h('h2', { class: styles[commandStyleKeys.dialogTitle] }, [props.title]),
				h('p', { class: styles[commandStyleKeys.dialogDescription] }, [props.description]),
				...(slots.default?.() ?? []),
			];

			if (props.showCloseButton) {
				dialogChildren.push(
					h(
						'button',
						{
							type: 'button',
							'aria-label': '关闭',
							class: styles[commandStyleKeys.dialogClose],
							onClick: handleCloseClick,
						},
						[
							h(
								'svg',
								{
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

			return h(Teleport, { to: portalContainer.value }, [
				h('div', [
					h('div', { class: styles[commandStyleKeys.dialogOverlay], onClick: handleOverlayClick }),
					h('div', { class: [styles[commandStyleKeys.dialogContent], attrs.class], role: 'dialog', 'aria-modal': 'true' }, dialogChildren),
				]),
			]);
		};
	},
});

export default Command;
