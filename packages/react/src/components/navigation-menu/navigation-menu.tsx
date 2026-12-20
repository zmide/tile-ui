import React, { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Slot } from '@radix-ui/react-slot';
import { getNavigationMenuActiveState, getNavigationMenuNextIndex, getNavigationMenuState, navigationMenuStyleKeys } from '@tile-ui/core';
import type { NavigationMenuBaseProps, NavigationMenuItemBaseProps, NavigationMenuLinkBaseProps } from '@tile-ui/core';
import styles from '@tile-ui/styles/scss/components/navigation-menu.module.scss';

interface NavigationMenuContextValue {
	activeValue: string | undefined;
	setActiveValue: (value: string | undefined) => void;
	cancelCloseTimer: () => void;
	viewportEnabled: boolean;
	viewportRef: React.RefObject<HTMLDivElement | null>;
	setIndicatorRect: (rect: { left: number; width: number } | null) => void;
	indicatorRect: { left: number; width: number } | null;
}

const NavigationMenuContext = createContext<NavigationMenuContextValue | null>(null);

function useNavigationMenuContext(): NavigationMenuContextValue {
	const context = useContext(NavigationMenuContext);
	if (!context) {
		throw new Error('NavigationMenu 子组件必须位于 <NavigationMenu> 内部。');
	}
	return context;
}

interface NavigationMenuItemContextValue {
	value: string;
	isActive: boolean;
	triggerRef: React.RefObject<HTMLButtonElement | null>;
}

const NavigationMenuItemContext = createContext<NavigationMenuItemContextValue | null>(null);

function useNavigationMenuItemContext(): NavigationMenuItemContextValue {
	const context = useContext(NavigationMenuItemContext);
	if (!context) {
		throw new Error('NavigationMenu 触发器/内容必须位于 <NavigationMenuItem> 内部。');
	}
	return context;
}

function NavigationMenuChevronIcon({ state }: { state: 'open' | 'closed' }) {
	return (
		<svg
			className={styles[navigationMenuStyleKeys.chevron]}
			data-state={state}
			xmlns="http://www.w3.org/2000/svg"
			width="16"
			height="16"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth="2"
			strokeLinecap="round"
			strokeLinejoin="round"
			aria-hidden="true">
			<path d="m6 9 6 6 6-6" />
		</svg>
	);
}

export interface NavigationMenuProps extends Omit<React.HTMLAttributes<HTMLElement>, 'defaultValue'>, NavigationMenuBaseProps {}

const NAVIGATION_MENU_CLOSE_DELAY = 150;

const NavigationMenu = React.forwardRef<HTMLElement, NavigationMenuProps>(
	({ className = '', viewport = true, value, defaultValue, onValueChange, onMouseEnter, onMouseLeave, children, ...props }, ref) => {
		const [internalValue, setInternalValue] = useState(defaultValue);
		const activeValue = value !== undefined ? value : internalValue;
		const rootRef = useRef<HTMLElement | null>(null);
		const viewportRef = useRef<HTMLDivElement | null>(null);
		const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
		const [indicatorRect, setIndicatorRect] = useState<{ left: number; width: number } | null>(null);

		function setRootRef(element: HTMLElement | null) {
			rootRef.current = element;
			if (typeof ref === 'function') {
				ref(element);
			} else if (ref) {
				ref.current = element;
			}
		}

		const cancelCloseTimer = useCallback(() => {
			if (closeTimerRef.current !== null) {
				clearTimeout(closeTimerRef.current);
				closeTimerRef.current = null;
			}
		}, []);

		useEffect(() => cancelCloseTimer, [cancelCloseTimer]);

		const setActiveValue = useCallback(
			(next: string | undefined) => {
				cancelCloseTimer();
				if (value === undefined) {
					setInternalValue(next);
				}
				onValueChange?.(next);
			},
			[value, onValueChange, cancelCloseTimer],
		);

		useEffect(() => {
			if (activeValue === undefined) {
				setIndicatorRect(null);
				return;
			}

			function handlePointerDown(event: PointerEvent) {
				const target = event.target as Node | null;
				if (!target || rootRef.current?.contains(target)) {
					return;
				}
				setActiveValue(undefined);
			}

			function handleKeyDown(event: KeyboardEvent) {
				if (event.key === 'Escape') {
					setActiveValue(undefined);
				}
			}

			document.addEventListener('pointerdown', handlePointerDown);
			document.addEventListener('keydown', handleKeyDown);

			return () => {
				document.removeEventListener('pointerdown', handlePointerDown);
				document.removeEventListener('keydown', handleKeyDown);
			};
		}, [activeValue, setActiveValue]);

		function handleMouseEnter(event: React.MouseEvent<HTMLElement>) {
			onMouseEnter?.(event);
			if (!event.defaultPrevented) {
				cancelCloseTimer();
			}
		}

		function handleMouseLeave(event: React.MouseEvent<HTMLElement>) {
			onMouseLeave?.(event);
			if (!event.defaultPrevented && activeValue !== undefined) {
				cancelCloseTimer();
				closeTimerRef.current = setTimeout(() => {
					closeTimerRef.current = null;
					setActiveValue(undefined);
				}, NAVIGATION_MENU_CLOSE_DELAY);
			}
		}

		return (
			<NavigationMenuContext.Provider value={{ activeValue, setActiveValue, cancelCloseTimer, viewportEnabled: viewport, viewportRef, setIndicatorRect, indicatorRect }}>
				<nav
					ref={setRootRef}
					data-viewport={viewport}
					className={`${styles[navigationMenuStyleKeys.root]} ${className}`}
					onMouseEnter={handleMouseEnter}
					onMouseLeave={handleMouseLeave}
					{...props}>
					{children}
					{viewport && <NavigationMenuViewport />}
				</nav>
			</NavigationMenuContext.Provider>
		);
	},
);
NavigationMenu.displayName = 'NavigationMenu';

export interface NavigationMenuListProps extends React.HTMLAttributes<HTMLUListElement> {}

const NavigationMenuList = React.forwardRef<HTMLUListElement, NavigationMenuListProps>(({ className = '', children, onKeyDown, ...props }, ref) => {
	function handleKeyDown(event: React.KeyboardEvent<HTMLUListElement>) {
		onKeyDown?.(event);

		const isNext = event.key === 'ArrowRight';
		const isPrev = event.key === 'ArrowLeft';
		const isHome = event.key === 'Home';
		const isEnd = event.key === 'End';
		if (!isNext && !isPrev && !isHome && !isEnd) {
			return;
		}

		const triggers = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button')).filter((trigger) => !trigger.disabled);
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

	return (
		<ul ref={ref} onKeyDown={handleKeyDown} className={`${styles[navigationMenuStyleKeys.list]} ${className}`} {...props}>
			{children}
		</ul>
	);
});
NavigationMenuList.displayName = 'NavigationMenuList';

export interface NavigationMenuItemProps extends React.HTMLAttributes<HTMLLIElement>, NavigationMenuItemBaseProps {}

const NavigationMenuItem = React.forwardRef<HTMLLIElement, NavigationMenuItemProps>(({ className = '', value, children, ...props }, ref) => {
	const { activeValue } = useNavigationMenuContext();
	const triggerRef = useRef<HTMLButtonElement | null>(null);
	const isActive = activeValue === value;

	return (
		<NavigationMenuItemContext.Provider value={{ value, isActive, triggerRef }}>
			<li ref={ref} className={`${styles[navigationMenuStyleKeys.item]} ${className}`} {...props}>
				{children}
			</li>
		</NavigationMenuItemContext.Provider>
	);
});
NavigationMenuItem.displayName = 'NavigationMenuItem';

export interface NavigationMenuTriggerProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {}

const NavigationMenuTrigger = React.forwardRef<HTMLButtonElement, NavigationMenuTriggerProps>(({ className = '', children, onClick, onMouseEnter, disabled, ...props }, ref) => {
	const { activeValue, setActiveValue, setIndicatorRect } = useNavigationMenuContext();
	const { value, isActive, triggerRef } = useNavigationMenuItemContext();

	function setRef(element: HTMLButtonElement | null) {
		triggerRef.current = element;
		if (typeof ref === 'function') {
			ref(element);
		} else if (ref) {
			ref.current = element;
		}
	}

	useLayoutEffect(() => {
		if (!isActive || !triggerRef.current) {
			return;
		}
		const root = triggerRef.current.closest('nav');
		const rootRect = root?.getBoundingClientRect();
		const triggerRect = triggerRef.current.getBoundingClientRect();
		if (!rootRect) {
			return;
		}
		setIndicatorRect({ left: triggerRect.left - rootRect.left, width: triggerRect.width });
	}, [isActive, setIndicatorRect, activeValue, triggerRef]);

	function handleClick(event: React.MouseEvent<HTMLButtonElement>) {
		onClick?.(event);
		if (!event.defaultPrevented && !disabled) {
			setActiveValue(isActive ? undefined : value);
		}
	}

	function handleMouseEnter(event: React.MouseEvent<HTMLButtonElement>) {
		onMouseEnter?.(event);
		if (!event.defaultPrevented && !disabled) {
			setActiveValue(value);
		}
	}

	const state = getNavigationMenuState(isActive);

	return (
		<button
			ref={setRef}
			type="button"
			disabled={disabled}
			aria-expanded={isActive}
			data-state={state}
			data-disabled={disabled ? 'true' : undefined}
			className={`${styles[navigationMenuStyleKeys.trigger]} ${className}`}
			{...props}
			onClick={handleClick}
			onMouseEnter={handleMouseEnter}>
			{children}
			<NavigationMenuChevronIcon state={state} />
		</button>
	);
});
NavigationMenuTrigger.displayName = 'NavigationMenuTrigger';

export interface NavigationMenuContentProps extends React.HTMLAttributes<HTMLDivElement> {}

const NavigationMenuContent = React.forwardRef<HTMLDivElement, NavigationMenuContentProps>(({ className = '', onMouseEnter, children, ...props }, ref) => {
	const { viewportEnabled, viewportRef, cancelCloseTimer } = useNavigationMenuContext();
	const { isActive } = useNavigationMenuItemContext();

	const state = getNavigationMenuState(isActive);
	const classes = [styles[navigationMenuStyleKeys.content], className].filter(Boolean).join(' ');

	function handleMouseEnter(event: React.MouseEvent<HTMLDivElement>) {
		onMouseEnter?.(event);
		if (!event.defaultPrevented) {
			cancelCloseTimer();
		}
	}

	const content = (
		<div ref={ref} data-state={state} data-viewport={viewportEnabled} className={classes} onMouseEnter={handleMouseEnter} {...props}>
			{children}
		</div>
	);

	if (!viewportEnabled) {
		return isActive ? content : null;
	}

	if (typeof document === 'undefined' || !viewportRef.current) {
		return null;
	}

	return isActive ? createPortal(content, viewportRef.current) : null;
});
NavigationMenuContent.displayName = 'NavigationMenuContent';

export interface NavigationMenuViewportProps extends React.HTMLAttributes<HTMLDivElement> {}

const NavigationMenuViewport = React.forwardRef<HTMLDivElement, NavigationMenuViewportProps>(({ className = '', onMouseEnter, children, ...props }, ref) => {
	const { activeValue, viewportRef, cancelCloseTimer } = useNavigationMenuContext();
	const state = getNavigationMenuState(activeValue !== undefined);
	const classes = [styles[navigationMenuStyleKeys.viewport], className].filter(Boolean).join(' ');

	function handleMouseEnter(event: React.MouseEvent<HTMLDivElement>) {
		onMouseEnter?.(event);
		if (!event.defaultPrevented) {
			cancelCloseTimer();
		}
	}

	return (
		<div ref={ref} data-state={state} className={classes} onMouseEnter={handleMouseEnter} {...props}>
			<div ref={viewportRef} className={styles[navigationMenuStyleKeys.viewportInner]}>
				{children}
			</div>
		</div>
	);
});
NavigationMenuViewport.displayName = 'NavigationMenuViewport';

export interface NavigationMenuIndicatorProps extends React.HTMLAttributes<HTMLDivElement> {
	style?: React.CSSProperties;
}

const NavigationMenuIndicator = React.forwardRef<HTMLDivElement, NavigationMenuIndicatorProps>(({ className = '', style, ...props }, ref) => {
	const { indicatorRect } = useNavigationMenuContext();
	const visible = indicatorRect !== null;
	const state = visible ? 'visible' : 'hidden';
	const classes = [styles[navigationMenuStyleKeys.indicator], className].filter(Boolean).join(' ');
	const indicatorStyle: React.CSSProperties | undefined = indicatorRect ? { left: `${indicatorRect.left}px`, width: `${indicatorRect.width}px` } : undefined;

	return (
		<div ref={ref} data-state={state} className={classes} {...props} style={{ ...indicatorStyle, ...style }}>
			<div className={styles[navigationMenuStyleKeys.indicatorArrow]} />
		</div>
	);
});
NavigationMenuIndicator.displayName = 'NavigationMenuIndicator';

export interface NavigationMenuLinkProps extends React.AnchorHTMLAttributes<HTMLAnchorElement>, NavigationMenuLinkBaseProps {}

const NavigationMenuLink = React.forwardRef<HTMLAnchorElement, NavigationMenuLinkProps>(({ className = '', active = false, asChild = false, children, ...props }, ref) => {
	const Comp = asChild ? Slot : 'a';
	const state = getNavigationMenuActiveState(active);

	return (
		<Comp ref={ref} data-active={state} className={`${styles[navigationMenuStyleKeys.link]} ${className}`} {...props}>
			{children}
		</Comp>
	);
});
NavigationMenuLink.displayName = 'NavigationMenuLink';

export {
	NavigationMenu,
	NavigationMenuList,
	NavigationMenuItem,
	NavigationMenuTrigger,
	NavigationMenuContent,
	NavigationMenuViewport,
	NavigationMenuIndicator,
	NavigationMenuLink,
};
export default NavigationMenu;
