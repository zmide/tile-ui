import { computed, defineComponent, h, inject, onBeforeUnmount, provide, ref, type ComputedRef, type InjectionKey, type PropType } from 'vue';
import { clampSliderValue, getSliderOffsetStyle, getSliderPercent, sliderStyleKeys } from '@tile-ui/core';
import type { SliderOrientation } from '@tile-ui/core';
import styles from '@tile-ui/styles/scss/components/slider.module.scss';

interface SliderContextValue {
	value: number;
	min: number;
	max: number;
	step: number;
	orientation: SliderOrientation;
	disabled: boolean;
	setValue: (value: number) => void;
}

type SliderContext = ComputedRef<SliderContextValue>;

const SliderContextKey: InjectionKey<SliderContext> = Symbol('tile-slider');

function getStepPrecision(value: number): number {
	const exponent = value.toString().match(/e-(\d+)$/)?.[1];
	if (exponent) return Number(exponent);
	return value.toString().split('.')[1]?.length ?? 0;
}

function snapSliderValue(value: number, min: number, max: number, step: number): number {
	const safeStep = Number.isFinite(step) && step > 0 ? step : 1;
	const clamped = clampSliderValue(value, min, max);
	if (clamped === min || clamped === max) return clamped;
	const precision = Math.max(getStepPrecision(min), getStepPrecision(max), getStepPrecision(safeStep));
	const snapped = min + Math.round((clamped - min) / safeStep) * safeStep;
	return clampSliderValue(Number(snapped.toFixed(precision)), min, max);
}

export const Slider = defineComponent({
	name: 'Slider',
	props: {
		modelValue: { type: Number, default: undefined },
		defaultValue: { type: Number, default: 0 },
		min: { type: Number, default: 0 },
		max: { type: Number, default: 100 },
		step: { type: Number, default: 1 },
		orientation: {
			type: String as PropType<SliderOrientation>,
			default: 'horizontal',
		},
		disabled: { type: Boolean, default: false },
	},
	emits: ['update:modelValue', 'change'],
	setup(props, { emit, slots }) {
		const internalValue = ref(props.defaultValue);
		const currentValue = computed(() => (props.modelValue !== undefined ? props.modelValue : internalValue.value));
		const clampedValue = computed(() => clampSliderValue(currentValue.value, props.min, props.max));
		const rootRef = ref<HTMLElement | null>(null);
		let activePointerId: number | null = null;
		let lastMoveEvent: PointerEvent | null = null;
		let cleanupDocListeners: (() => void) | null = null;

		function setValue(next: number) {
			if (props.disabled) {
				return;
			}
			const stepped = snapSliderValue(next, props.min, props.max, props.step);
			if (props.modelValue === undefined) {
				internalValue.value = stepped;
			}
			emit('update:modelValue', stepped);
			emit('change', stepped);
		}

		function updateFromEvent(event: PointerEvent, element: HTMLElement) {
			const rect = element.getBoundingClientRect();
			const size = props.orientation === 'vertical' ? rect.height : rect.width;
			if (size <= 0) {
				return;
			}
			const ratio = props.orientation === 'vertical' ? 1 - (event.clientY - rect.top) / size : (event.clientX - rect.left) / size;
			setValue(props.min + ratio * (props.max - props.min));
		}

		function finishDrag() {
			const pointerId = activePointerId;
			const current = rootRef.value;
			activePointerId = null;
			lastMoveEvent = null;
			cleanupDocListeners?.();
			cleanupDocListeners = null;
			if (current && pointerId !== null) {
				try {
					if (typeof current.hasPointerCapture !== 'function' || current.hasPointerCapture(pointerId)) {
						current.releasePointerCapture?.(pointerId);
					}
				} catch {
					// ignore environments without pointer capture support
				}
			}
		}

		function handlePointerdown(event: PointerEvent) {
			if (props.disabled) {
				return;
			}
			const current = (event.currentTarget as HTMLElement | null) ?? rootRef.value;
			if (!current) {
				return;
			}
			finishDrag();
			const pointerId = event.pointerId ?? 0;
			activePointerId = pointerId;
			if (typeof event.pointerId === 'number') {
				try {
					current.setPointerCapture?.(event.pointerId);
				} catch {
					// ignore environments without pointer capture support
				}
			}
			updateFromEvent(event, current);

			if (typeof document !== 'undefined') {
				const handleDocumentPointerMove = (moveEvent: PointerEvent) => {
					if (moveEvent === lastMoveEvent) {
						return;
					}
					if (activePointerId === null || (moveEvent.pointerId ?? 0) !== activePointerId) {
						return;
					}
					if (props.disabled) {
						finishDrag();
						return;
					}
					updateFromEvent(moveEvent, current);
				};

				const handleDocumentPointerUp = (upEvent: PointerEvent) => {
					if (activePointerId !== null && (upEvent.pointerId ?? 0) !== activePointerId) {
						return;
					}
					finishDrag();
				};

				document.addEventListener('pointermove', handleDocumentPointerMove);
				document.addEventListener('pointerup', handleDocumentPointerUp);
				document.addEventListener('pointercancel', handleDocumentPointerUp);
				cleanupDocListeners = () => {
					document.removeEventListener('pointermove', handleDocumentPointerMove);
					document.removeEventListener('pointerup', handleDocumentPointerUp);
					document.removeEventListener('pointercancel', handleDocumentPointerUp);
				};
			}
		}

		function handlePointermove(event: PointerEvent) {
			if (props.disabled) {
				return;
			}
			if (activePointerId === null || (event.pointerId ?? 0) !== activePointerId) {
				return;
			}
			const current = (event.currentTarget as HTMLElement | null) ?? rootRef.value;
			if (!current) {
				return;
			}
			lastMoveEvent = event;
			updateFromEvent(event, current);
		}

		function handlePointerup(event: PointerEvent) {
			if (activePointerId !== null && (event.pointerId ?? 0) !== activePointerId) {
				return;
			}
			finishDrag();
		}

		onBeforeUnmount(finishDrag);

		const context = computed<SliderContextValue>(() => ({
			value: clampedValue.value,
			min: props.min,
			max: props.max,
			step: props.step,
			orientation: props.orientation,
			disabled: props.disabled,
			setValue,
		}));

		provide(SliderContextKey, context);

		return () =>
			h(
				'div',
				{
					ref: rootRef,
					class: styles[sliderStyleKeys.root],
					'data-orientation': props.orientation,
					'data-disabled': props.disabled,
					onPointerdown: handlePointerdown,
					onPointermove: handlePointermove,
					onPointerup: handlePointerup,
					onPointercancel: handlePointerup,
					onLostpointercapture: finishDrag,
				},
				slots.default?.(),
			);
	},
});

export const SliderTrack = defineComponent({
	name: 'SliderTrack',
	setup(_props, { slots }) {
		const context = inject(SliderContextKey);
		if (!context) {
			throw new Error('SliderTrack must be used within <Slider>.');
		}

		return () => h('div', { class: styles[sliderStyleKeys.track], 'data-orientation': context.value.orientation }, slots.default?.());
	},
});

export const SliderRange = defineComponent({
	name: 'SliderRange',
	setup(_props) {
		const context = inject(SliderContextKey);
		if (!context) {
			throw new Error('SliderRange must be used within <Slider>.');
		}

		return () => {
			const percent = getSliderPercent(context.value.value, context.value.min, context.value.max);
			const style = context.value.orientation === 'vertical' ? { top: 'auto', bottom: '0', height: `${percent}%` } : { width: `${percent}%` };
			return h('div', { class: styles[sliderStyleKeys.range], 'data-orientation': context.value.orientation, style });
		};
	},
});

export const SliderThumb = defineComponent({
	name: 'SliderThumb',
	setup(_props) {
		const contextValue = inject(SliderContextKey);
		if (!contextValue) {
			throw new Error('SliderThumb must be used within <Slider>.');
		}
		const context: SliderContext = contextValue;

		function handleKeydown(event: KeyboardEvent) {
			const { value, min, max, step, disabled } = context.value;
			if (disabled) {
				return;
			}

			if (event.key === 'Home') {
				context.value.setValue(min);
				event.preventDefault();
				return;
			}

			if (event.key === 'End') {
				context.value.setValue(max);
				event.preventDefault();
				return;
			}

			let delta = 0;
			if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
				delta = 1;
			} else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
				delta = -1;
			} else if (event.key === 'PageUp') {
				delta = 10;
			} else if (event.key === 'PageDown') {
				delta = -10;
			}

			if (delta !== 0) {
				context.value.setValue(value + delta * step);
				event.preventDefault();
			}
		}

		return () => {
			const percent = getSliderPercent(context.value.value, context.value.min, context.value.max);
			const thumbStyle =
				context.value.orientation === 'vertical'
					? { top: `${100 - percent}%` }
					: getSliderOffsetStyle(context.value.value, context.value.min, context.value.max, context.value.orientation);

			return h('span', {
				role: 'slider',
				tabindex: context.value.disabled ? -1 : 0,
				'aria-disabled': context.value.disabled,
				'aria-valuemin': context.value.min,
				'aria-valuemax': context.value.max,
				'aria-valuenow': context.value.value,
				'aria-orientation': context.value.orientation,
				'data-orientation': context.value.orientation,
				class: styles[sliderStyleKeys.thumb],
				style: thumbStyle,
				onKeydown: handleKeydown,
			});
		};
	},
});

export default Slider;
