import React, { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { getToggleGroupItemState, getToggleStyleKeys, toggleGroupStyleKeys, toggleValueInList } from '@tile-ui/core';
import type { ToggleGroupBaseProps, ToggleGroupItemBaseProps } from '@tile-ui/core';
import styles from '@tile-ui/styles/scss/components/toggle-group.module.scss';

type ToggleGroupValue = string | string[];

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

interface RegisteredToggleItem {
	value: string;
	disabled: boolean;
	element: HTMLButtonElement;
}

interface ToggleGroupContextValue {
	type: 'single' | 'multiple';
	value: ToggleGroupValue;
	disabled: boolean;
	orientation: 'horizontal' | 'vertical';
	activeTabValue: string | null;
	registerItem: (item: RegisteredToggleItem) => () => void;
	onItemClick: (itemValue: string) => void;
	onItemFocus: (itemValue: string) => void;
	onItemKeyDown: (itemValue: string, event: React.KeyboardEvent<HTMLButtonElement>) => void;
}

const ToggleGroupContext = createContext<ToggleGroupContextValue | null>(null);

function useToggleGroupContext(): ToggleGroupContextValue {
	const context = useContext(ToggleGroupContext);
	if (!context) {
		throw new Error('ToggleGroupItem must be used within <ToggleGroup>.');
	}
	return context;
}

export interface ToggleGroupProps extends React.HTMLAttributes<HTMLDivElement>, ToggleGroupBaseProps {
	value?: string | string[];
	defaultValue?: string | string[];
	onValueChange?: (value: string | string[]) => void;
	disabled?: boolean;
	orientation?: 'horizontal' | 'vertical';
}

const ToggleGroup = React.forwardRef<HTMLDivElement, ToggleGroupProps>(
	({ className = '', type = 'single', value, defaultValue, onValueChange, disabled = false, orientation = 'horizontal', children, ...props }, ref) => {
		const [internalValue, setInternalValue] = useState<ToggleGroupValue>(defaultValue ?? (type === 'single' ? '' : []));
		const currentValue = value !== undefined ? value : internalValue;
		const rootRef = useRef<HTMLDivElement | null>(null);
		const itemsRef = useRef<RegisteredToggleItem[]>([]);
		const [, setItemsVersion] = useState(0);
		const [focusedValue, setFocusedValue] = useState<string | null>(null);

		function setRootRef(element: HTMLDivElement | null) {
			rootRef.current = element;
			if (typeof ref === 'function') {
				ref(element);
			} else if (ref) {
				ref.current = element;
			}
		}

		const registerItem = useCallback((item: RegisteredToggleItem) => {
			itemsRef.current = itemsRef.current
				.filter((existing) => existing.element !== item.element)
				.concat(item)
				.sort((a, b) => {
					if (a.element === b.element) {
						return 0;
					}
					return a.element.compareDocumentPosition(b.element) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
				});
			setItemsVersion((version) => version + 1);

			return () => {
				itemsRef.current = itemsRef.current.filter((existing) => existing.element !== item.element);
				setItemsVersion((version) => version + 1);
			};
		}, []);

		useEffect(() => {
			if (typeof document !== 'undefined' && !rootRef.current?.contains(document.activeElement)) {
				setFocusedValue(null);
			}
		}, [currentValue]);

		const enabledItems = disabled ? [] : itemsRef.current.filter((item) => !item.disabled);
		const isSelected = (itemValue: string) => (type === 'single' ? currentValue === itemValue : Array.isArray(currentValue) ? currentValue.includes(itemValue) : false);

		let activeTabValue: string | null = null;
		if (focusedValue !== null && enabledItems.some((item) => item.value === focusedValue)) {
			activeTabValue = focusedValue;
		} else {
			const selectedEnabled = enabledItems.find((item) => isSelected(item.value));
			activeTabValue = selectedEnabled?.value ?? enabledItems[0]?.value ?? null;
		}

		function handleItemClick(itemValue: string) {
			if (disabled) {
				return;
			}
			let next: ToggleGroupValue;

			if (type === 'single') {
				next = currentValue === itemValue ? '' : itemValue;
			} else {
				const list = Array.isArray(currentValue) ? currentValue : [];
				next = toggleValueInList(itemValue, list);
			}

			if (value === undefined) {
				setInternalValue(next);
			}

			onValueChange?.(next);
		}

		const handleItemFocus = useCallback((itemValue: string) => {
			setFocusedValue(itemValue);
		}, []);

		function handleItemKeyDown(itemValue: string, event: React.KeyboardEvent<HTMLButtonElement>) {
			if (disabled) {
				return;
			}
			const enabled = itemsRef.current.filter((item) => !item.disabled);
			if (enabled.length === 0) {
				return;
			}
			const currentIndex = enabled.findIndex((item) => item.element === event.currentTarget || item.value === itemValue);
			let nextIndex: number | null = null;

			if (event.key === 'Home') {
				nextIndex = 0;
			} else if (event.key === 'End') {
				nextIndex = enabled.length - 1;
			} else if (orientation === 'horizontal') {
				if (event.key === 'ArrowRight') {
					nextIndex = currentIndex < 0 ? 0 : (currentIndex + 1) % enabled.length;
				} else if (event.key === 'ArrowLeft') {
					nextIndex = currentIndex < 0 ? enabled.length - 1 : (currentIndex - 1 + enabled.length) % enabled.length;
				}
			} else {
				if (event.key === 'ArrowDown') {
					nextIndex = currentIndex < 0 ? 0 : (currentIndex + 1) % enabled.length;
				} else if (event.key === 'ArrowUp') {
					nextIndex = currentIndex < 0 ? enabled.length - 1 : (currentIndex - 1 + enabled.length) % enabled.length;
				}
			}

			if (nextIndex !== null) {
				event.preventDefault();
				const target = enabled[nextIndex];
				if (target) {
					setFocusedValue(target.value);
					target.element.focus();
				}
			}
		}

		const context: ToggleGroupContextValue = {
			type,
			value: currentValue,
			disabled,
			orientation,
			activeTabValue,
			registerItem,
			onItemClick: handleItemClick,
			onItemFocus: handleItemFocus,
			onItemKeyDown: handleItemKeyDown,
		};

		return (
			<ToggleGroupContext.Provider value={context}>
				<div
					ref={setRootRef}
					role="group"
					aria-disabled={disabled || undefined}
					data-slot="toggle-group"
					data-type={type}
					data-orientation={orientation}
					className={`${styles[toggleGroupStyleKeys.root]} ${className}`}
					{...props}>
					{children}
				</div>
			</ToggleGroupContext.Provider>
		);
	},
);
ToggleGroup.displayName = 'ToggleGroup';

export interface ToggleGroupItemProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'value'>, ToggleGroupItemBaseProps {}

const ToggleGroupItem = React.forwardRef<HTMLButtonElement, ToggleGroupItemProps>(
	({ className = '', value, variant = 'default', size = 'default', disabled, tabIndex, onClick, onFocus, onKeyDown, children, ...props }, ref) => {
		const context = useToggleGroupContext();
		const buttonRef = useRef<HTMLButtonElement | null>(null);
		const selected = context.type === 'single' ? context.value === value : Array.isArray(context.value) ? context.value.includes(value) : false;
		const isDisabled = Boolean(context.disabled || disabled);
		const state = getToggleGroupItemState(selected);
		const styleKeys = getToggleStyleKeys(variant, size);
		const classes = [styles[toggleGroupStyleKeys.item], styles[styleKeys.variant], styles[styleKeys.size], className].filter(Boolean).join(' ');
		const isTabStop = !isDisabled && context.activeTabValue === value;

		function setButtonRef(element: HTMLButtonElement | null) {
			buttonRef.current = element;
			if (typeof ref === 'function') {
				ref(element);
			} else if (ref) {
				ref.current = element;
			}
		}

		useIsomorphicLayoutEffect(() => {
			const element = buttonRef.current;
			if (!element) {
				return;
			}
			return context.registerItem({ value, disabled: isDisabled, element });
		}, [context.registerItem, value, isDisabled]);

		function handleClick(event: React.MouseEvent<HTMLButtonElement>) {
			onClick?.(event);
			if (!event.defaultPrevented && !isDisabled) {
				context.onItemClick(value);
			}
		}

		function handleFocus(event: React.FocusEvent<HTMLButtonElement>) {
			onFocus?.(event);
			if (!isDisabled) {
				context.onItemFocus(value);
			}
		}

		function handleKeyDown(event: React.KeyboardEvent<HTMLButtonElement>) {
			onKeyDown?.(event);
			if (!event.defaultPrevented && !isDisabled) {
				context.onItemKeyDown(value, event);
			}
		}

		return (
			<button
				ref={setButtonRef}
				type="button"
				value={value}
				tabIndex={tabIndex ?? (isTabStop ? 0 : -1)}
				aria-pressed={selected}
				data-state={state}
				data-active={selected}
				disabled={isDisabled}
				className={classes}
				{...props}
				onClick={handleClick}
				onFocus={handleFocus}
				onKeyDown={handleKeyDown}>
				{children}
			</button>
		);
	},
);
ToggleGroupItem.displayName = 'ToggleGroupItem';

export { ToggleGroup, ToggleGroupItem };
export default ToggleGroup;
