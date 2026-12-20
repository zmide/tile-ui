import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { clampSliderValue, getSliderOffsetStyle, getSliderPercent, sliderStyleKeys } from '@tile-ui/core';
import type { SliderBaseProps } from '@tile-ui/core';
import styles from '@tile-ui/styles/scss/components/slider.module.scss';

interface SliderContextValue {
	value: number;
	min: number;
	max: number;
	step: number;
	orientation: 'horizontal' | 'vertical';
	disabled: boolean;
	setValue: (value: number) => void;
}

const SliderContext = createContext<SliderContextValue | null>(null);

function useSliderContext(): SliderContextValue {
	const context = useContext(SliderContext);
	if (!context) {
		throw new Error('Slider sub-components must be used within <Slider>.');
	}
	return context;
}

export interface SliderProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'value' | 'defaultValue'>, SliderBaseProps {}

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

const Slider = React.forwardRef<HTMLDivElement, SliderProps>(
	(
		{
			className = '',
			value,
			defaultValue = 0,
			min = 0,
			max = 100,
			step = 1,
			orientation = 'horizontal',
			disabled = false,
			onValueChange,
			onPointerDown,
			onPointerMove,
			onPointerUp,
			onPointerCancel,
			onLostPointerCapture,
			children,
			...props
		},
		ref,
	) => {
		const [internalValue, setInternalValue] = useState(defaultValue);
		const currentValue = value !== undefined ? value : internalValue;
		const clampedValue = clampSliderValue(currentValue, min, max);
		const rootRef = useRef<HTMLDivElement | null>(null);
		const activePointerRef = useRef<number | null>(null);
		const fallbackCleanupRef = useRef<(() => void) | null>(null);

		function setRootRef(element: HTMLDivElement | null) {
			rootRef.current = element;
			if (typeof ref === 'function') {
				ref(element);
			} else if (ref) {
				ref.current = element;
			}
		}

		function setValue(next: number) {
			if (disabled) {
				return;
			}
			const stepped = snapSliderValue(next, min, max, step);
			if (value === undefined) {
				setInternalValue(stepped);
			}
			onValueChange?.(stepped);
		}

		function updateFromClientPoint(clientX: number, clientY: number, element: HTMLElement) {
			const rect = element.getBoundingClientRect();
			const size = orientation === 'vertical' ? rect.height : rect.width;
			if (size <= 0) {
				return;
			}
			const ratio = orientation === 'vertical' ? 1 - (clientY - rect.top) / size : (clientX - rect.left) / size;
			setValue(min + ratio * (max - min));
		}

		const latestRef = useRef({ disabled, updateFromClientPoint });
		latestRef.current = { disabled, updateFromClientPoint };

		function hasCapture(element: HTMLElement | null, pointerId: number): boolean {
			if (!element || typeof element.hasPointerCapture !== 'function') {
				return false;
			}
			try {
				return element.hasPointerCapture(pointerId);
			} catch {
				return false;
			}
		}

		function releaseCapture(element: HTMLElement | null, pointerId: number) {
			if (!element || typeof element.releasePointerCapture !== 'function' || !hasCapture(element, pointerId)) {
				return;
			}
			try {
				element.releasePointerCapture(pointerId);
			} catch {
				// Pointer capture may already be released or unsupported.
			}
		}

		function removeFallbackListeners() {
			fallbackCleanupRef.current?.();
			fallbackCleanupRef.current = null;
		}

		function finishPointer(pointerId: number, release: boolean) {
			if (activePointerRef.current !== pointerId) {
				return;
			}
			activePointerRef.current = null;
			removeFallbackListeners();
			if (release) {
				releaseCapture(rootRef.current, pointerId);
			}
		}

		function attachFallbackListeners(doc: Document) {
			if (fallbackCleanupRef.current) {
				return;
			}
			const isRootTarget = (event: PointerEvent) => {
				const target = event.target;
				return !!target && 'nodeType' in target && !!rootRef.current?.contains(target as Node);
			};
			const handleFallbackMove = (event: PointerEvent) => {
				const pointerId = event.pointerId ?? 0;
				if (isRootTarget(event) || activePointerRef.current !== pointerId) {
					return;
				}
				const element = rootRef.current;
				if (!latestRef.current.disabled && element) {
					latestRef.current.updateFromClientPoint(event.clientX, event.clientY, element);
				}
			};
			const handleFallbackEnd = (event: PointerEvent) => {
				const pointerId = event.pointerId ?? 0;
				if (isRootTarget(event) || activePointerRef.current !== pointerId) {
					return;
				}
				finishPointer(pointerId, false);
			};

			doc.addEventListener('pointermove', handleFallbackMove);
			doc.addEventListener('pointerup', handleFallbackEnd);
			doc.addEventListener('pointercancel', handleFallbackEnd);
			fallbackCleanupRef.current = () => {
				doc.removeEventListener('pointermove', handleFallbackMove);
				doc.removeEventListener('pointerup', handleFallbackEnd);
				doc.removeEventListener('pointercancel', handleFallbackEnd);
			};
		}

		useEffect(() => {
			return () => {
				if (activePointerRef.current !== null) {
					const pointerId = activePointerRef.current;
					activePointerRef.current = null;
					fallbackCleanupRef.current?.();
					fallbackCleanupRef.current = null;
					releaseCapture(rootRef.current, pointerId);
				} else {
					fallbackCleanupRef.current?.();
					fallbackCleanupRef.current = null;
				}
			};
		}, []);

		function handlePointerDown(event: React.PointerEvent<HTMLDivElement>) {
			onPointerDown?.(event);
			if (event.defaultPrevented || disabled || (event.button !== undefined && event.button !== 0)) {
				return;
			}
			const element = event.currentTarget;
			const pointerId = event.pointerId ?? 0;
			if (activePointerRef.current !== null) {
				finishPointer(activePointerRef.current, true);
			}
			activePointerRef.current = pointerId;
			try {
				element.setPointerCapture?.(pointerId);
			} catch {
				// Unsupported environments fall back to document listeners.
			}
			if (!hasCapture(element, pointerId)) {
				attachFallbackListeners(element.ownerDocument);
			}
			updateFromClientPoint(event.clientX, event.clientY, element);
		}

		function handlePointerMove(event: React.PointerEvent<HTMLDivElement>) {
			onPointerMove?.(event);
			if (event.defaultPrevented || disabled) {
				return;
			}
			const element = event.currentTarget;
			const pointerId = event.pointerId ?? 0;
			if (activePointerRef.current !== pointerId || (!hasCapture(element, pointerId) && !fallbackCleanupRef.current)) {
				return;
			}
			updateFromClientPoint(event.clientX, event.clientY, element);
		}

		function handlePointerUp(event: React.PointerEvent<HTMLDivElement>) {
			onPointerUp?.(event);
			finishPointer(event.pointerId ?? 0, true);
		}

		function handlePointerCancel(event: React.PointerEvent<HTMLDivElement>) {
			onPointerCancel?.(event);
			finishPointer(event.pointerId ?? 0, true);
		}

		function handleLostPointerCapture(event: React.PointerEvent<HTMLDivElement>) {
			onLostPointerCapture?.(event);
			finishPointer(event.pointerId ?? 0, false);
		}

		return (
			<SliderContext.Provider value={{ value: clampedValue, min, max, step, orientation, disabled, setValue }}>
				<div
					{...props}
					ref={setRootRef}
					data-orientation={orientation}
					data-disabled={disabled}
					className={`${styles[sliderStyleKeys.root]} ${className}`}
					onPointerDown={handlePointerDown}
					onPointerMove={handlePointerMove}
					onPointerUp={handlePointerUp}
					onPointerCancel={handlePointerCancel}
					onLostPointerCapture={handleLostPointerCapture}>
					{children}
				</div>
			</SliderContext.Provider>
		);
	},
);
Slider.displayName = 'Slider';

export interface SliderTrackProps extends React.HTMLAttributes<HTMLDivElement> {}

const SliderTrack = React.forwardRef<HTMLDivElement, SliderTrackProps>(({ className = '', ...props }, ref) => {
	const context = useSliderContext();

	return <div ref={ref} data-orientation={context.orientation} className={`${styles[sliderStyleKeys.track]} ${className}`} {...props} />;
});
SliderTrack.displayName = 'SliderTrack';

export interface SliderRangeProps extends React.HTMLAttributes<HTMLDivElement> {}

const SliderRange = React.forwardRef<HTMLDivElement, SliderRangeProps>(({ className = '', style, ...props }, ref) => {
	const context = useSliderContext();
	const percent = getSliderPercent(context.value, context.min, context.max);
	const rangeStyle = context.orientation === 'vertical' ? { top: 'auto', bottom: 0, height: `${percent}%` } : { width: `${percent}%` };

	return <div ref={ref} data-orientation={context.orientation} className={`${styles[sliderStyleKeys.range]} ${className}`} {...props} style={{ ...style, ...rangeStyle }} />;
});
SliderRange.displayName = 'SliderRange';

export interface SliderThumbProps extends React.HTMLAttributes<HTMLSpanElement> {}

const SliderThumb = React.forwardRef<HTMLSpanElement, SliderThumbProps>(({ className = '', style, onKeyDown, ...props }, ref) => {
	const context = useSliderContext();
	const percent = getSliderPercent(context.value, context.min, context.max);
	const offsetStyle = context.orientation === 'vertical' ? { top: `${100 - percent}%` } : getSliderOffsetStyle(context.value, context.min, context.max, context.orientation);

	function handleKeyDown(event: React.KeyboardEvent<HTMLSpanElement>) {
		onKeyDown?.(event);
		if (event.defaultPrevented || context.disabled) {
			return;
		}

		const pageStep = context.step * 10;
		let next: number | undefined;

		switch (event.key) {
			case 'Home':
				next = context.min;
				break;
			case 'End':
				next = context.max;
				break;
			case 'ArrowRight':
			case 'ArrowUp':
				next = context.value + context.step;
				break;
			case 'ArrowLeft':
			case 'ArrowDown':
				next = context.value - context.step;
				break;
			case 'PageUp':
				next = context.value + pageStep;
				break;
			case 'PageDown':
				next = context.value - pageStep;
				break;
		}

		if (next !== undefined) {
			event.preventDefault();
			context.setValue(next);
		}
	}

	return (
		<span
			{...props}
			ref={ref}
			role="slider"
			tabIndex={context.disabled ? -1 : 0}
			aria-disabled={context.disabled}
			aria-valuemin={context.min}
			aria-valuemax={context.max}
			aria-valuenow={context.value}
			aria-orientation={context.orientation}
			data-orientation={context.orientation}
			className={`${styles[sliderStyleKeys.thumb]} ${className}`}
			style={{ ...style, ...offsetStyle }}
			onKeyDown={handleKeyDown}
		/>
	);
});
SliderThumb.displayName = 'SliderThumb';

export { Slider, SliderTrack, SliderRange, SliderThumb };
export default Slider;
