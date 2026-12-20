import { computed, defineComponent, h, inject, mergeProps, provide, ref, type ComputedRef, type InjectionKey, type PropType } from 'vue';
import { getToggleGroupItemState, getToggleStyleKeys, toggleGroupStyleKeys, toggleValueInList } from '@tile-ui/core';
import type { RadioGroupOrientation, ToggleGroupType, ToggleVariant, ToggleSize } from '@tile-ui/core';
import styles from '@tile-ui/styles/scss/components/toggle-group.module.scss';

type ToggleGroupValue = string | string[];

interface ToggleGroupContextValue {
	type: 'single' | 'multiple';
	value: ToggleGroupValue;
	disabled: boolean;
	orientation: RadioGroupOrientation;
	onItemClick: (itemValue: string) => void;
}

type ToggleGroupContext = ComputedRef<ToggleGroupContextValue>;

const ToggleGroupContextKey: InjectionKey<ToggleGroupContext> = Symbol('tile-toggle-group');

export const ToggleGroup = defineComponent({
	name: 'ToggleGroup',
	inheritAttrs: false,
	props: {
		modelValue: {
			type: [String, Array] as PropType<string | string[]>,
			default: undefined,
		},
		defaultValue: {
			type: [String, Array] as PropType<string | string[]>,
			default: undefined,
		},
		type: {
			type: String as PropType<ToggleGroupType>,
			default: 'single',
		},
		orientation: {
			type: String as PropType<RadioGroupOrientation>,
			default: 'horizontal',
		},
		disabled: {
			type: Boolean,
			default: false,
		},
	},
	emits: ['update:modelValue', 'change'],
	setup(props, { emit, slots, attrs }) {
		const internalValue = ref<string | string[]>(props.defaultValue ?? (props.type === 'single' ? '' : []));
		const currentValue = computed(() => (props.modelValue !== undefined ? props.modelValue : internalValue.value));

		function handleItemClick(itemValue: string) {
			if (props.disabled) {
				return;
			}
			let next: string | string[];

			if (props.type === 'single') {
				next = currentValue.value === itemValue ? '' : itemValue;
			} else {
				const list = Array.isArray(currentValue.value) ? currentValue.value : [];
				next = toggleValueInList(itemValue, list);
			}

			if (props.modelValue === undefined) {
				internalValue.value = next;
			}

			emit('update:modelValue', next);
			emit('change', next);
		}

		const context = computed<ToggleGroupContextValue>(() => ({
			type: props.type,
			value: currentValue.value,
			disabled: props.disabled,
			orientation: props.orientation,
			onItemClick: handleItemClick,
		}));

		provide(ToggleGroupContextKey, context);

		return () =>
			h(
				'div',
				mergeProps(attrs, {
					role: 'group',
					'aria-disabled': props.disabled ? 'true' : undefined,
					'data-slot': 'toggle-group',
					'data-type': props.type,
					'data-orientation': props.orientation,
					class: styles[toggleGroupStyleKeys.root],
				}),
				slots.default?.(),
			);
	},
});

export const ToggleGroupItem = defineComponent({
	name: 'ToggleGroupItem',
	inheritAttrs: false,
	props: {
		value: { type: String, required: true },
		variant: {
			type: String as PropType<ToggleVariant>,
			default: 'default',
		},
		size: {
			type: String as PropType<ToggleSize>,
			default: 'default',
		},
		disabled: { type: Boolean, default: false },
	},
	setup(props, { slots, attrs }) {
		const context = inject(ToggleGroupContextKey);
		if (!context) {
			throw new Error('ToggleGroupItem must be used within <ToggleGroup>.');
		}
		const contextRef = context;

		const selected = computed(() =>
			contextRef.value.type === 'single'
				? contextRef.value.value === props.value
				: Array.isArray(contextRef.value.value)
					? contextRef.value.value.includes(props.value)
					: false,
		);
		const isDisabled = computed(() => contextRef.value.disabled || props.disabled);
		const state = computed(() => getToggleGroupItemState(selected.value));
		const styleKeys = computed(() => getToggleStyleKeys(props.variant, props.size));
		const classes = computed(() => [styles[toggleGroupStyleKeys.item], styles[styleKeys.value.variant], styles[styleKeys.value.size]]);

		function handleClick(event: MouseEvent) {
			if (event.defaultPrevented || isDisabled.value) {
				return;
			}
			contextRef.value.onItemClick(props.value);
		}

		return () =>
			h(
				'button',
				mergeProps(attrs, {
					type: 'button',
					value: props.value,
					'aria-pressed': selected.value ? 'true' : 'false',
					'data-state': state.value,
					'data-active': selected.value,
					disabled: isDisabled.value,
					class: classes.value,
					onClick: handleClick,
				}),
				slots.default?.(),
			);
	},
});

export default ToggleGroup;
