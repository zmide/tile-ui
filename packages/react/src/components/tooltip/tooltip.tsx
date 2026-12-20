import React, { createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Slot } from '@radix-ui/react-slot';
import { getTooltipPosition, getTooltipState, tooltipStyleKeys, TOOLTIP_CLOSE_DELAY_MS } from '@tile-ui/core';
import type { TooltipBaseProps, TooltipContentBaseProps, TooltipPosition, TooltipProviderBaseProps, TooltipTriggerBaseProps } from '@tile-ui/core';
import { usePortalContainer, type PortalContainer } from '../portal';
import styles from '@tile-ui/styles/scss/components/tooltip.module.scss';

interface TooltipContextValue {
	open: boolean;
	triggerRef: React.RefObject<HTMLElement | null>;
	contentId: string;
	setOpen: (open: boolean) => void;
	scheduleOpen: () => void;
	scheduleClose: () => void;
	clearTimers: () => void;
}

const TooltipContext = createContext<TooltipContextValue | null>(null);

function useTooltipContext(): TooltipContextValue {
	const context = useContext(TooltipContext);
	if (!context) {
		throw new Error('Tooltip sub-components must be used within <Tooltip>.');
	}
	return context;
}

interface TooltipProviderContextValue {
	delayDuration: number;
}

const TooltipProviderContext = createContext<TooltipProviderContextValue>({ delayDuration: 0 });

export interface TooltipProviderProps extends TooltipProviderBaseProps {
	children?: React.ReactNode;
}

function TooltipProvider({ delayDuration = 0, children }: TooltipProviderProps) {
	return <TooltipProviderContext.Provider value={{ delayDuration }}>{children}</TooltipProviderContext.Provider>;
}

TooltipProvider.displayName = 'TooltipProvider';

export interface TooltipProps extends React.HTMLAttributes<HTMLDivElement>, TooltipBaseProps {}

const Tooltip = React.forwardRef<HTMLDivElement, TooltipProps>(({ className = '', open, defaultOpen = false, onOpenChange, children, ...props }, ref) => {
	const [internalOpen, setInternalOpen] = useState(defaultOpen);
	const isOpen = open !== undefined ? open : internalOpen;
	const triggerRef = useRef<HTMLElement | null>(null);
	const contentId = useId();
	const provider = useContext(TooltipProviderContext);
	const openTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
	const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

	const setOpen = useCallback(
		(next: boolean) => {
			if (open === undefined) {
				setInternalOpen(next);
			}
			onOpenChange?.(next);
		},
		[open, onOpenChange],
	);

	const clearTimers = useCallback(() => {
		if (openTimer.current) {
			clearTimeout(openTimer.current);
			openTimer.current = null;
		}
		if (closeTimer.current) {
			clearTimeout(closeTimer.current);
			closeTimer.current = null;
		}
	}, []);

	const scheduleOpen = useCallback(() => {
		clearTimers();
		openTimer.current = setTimeout(() => {
			openTimer.current = null;
			setOpen(true);
		}, provider.delayDuration);
	}, [clearTimers, provider.delayDuration, setOpen]);

	const scheduleClose = useCallback(() => {
		clearTimers();
		closeTimer.current = setTimeout(() => {
			closeTimer.current = null;
			setOpen(false);
		}, TOOLTIP_CLOSE_DELAY_MS);
	}, [clearTimers, setOpen]);

	useEffect(() => clearTimers, [clearTimers]);

	return (
		<TooltipContext.Provider value={{ open: isOpen, triggerRef, contentId, setOpen, scheduleOpen, scheduleClose, clearTimers }}>
			<div ref={ref} className={`${styles[tooltipStyleKeys.root]} ${className}`} {...props}>
				{children}
			</div>
		</TooltipContext.Provider>
	);
});
Tooltip.displayName = 'Tooltip';

export interface TooltipTriggerProps extends React.ButtonHTMLAttributes<HTMLButtonElement>, TooltipTriggerBaseProps {}

const TooltipTrigger = React.forwardRef<HTMLButtonElement, TooltipTriggerProps>(
	({ className = '', asChild = false, type, children, onMouseEnter, onMouseLeave, onFocus, onBlur, onKeyDown, ...props }, ref) => {
		const context = useTooltipContext();

		function handleMouseEnter(event: React.MouseEvent<HTMLButtonElement>) {
			onMouseEnter?.(event);
			if (!event.defaultPrevented) {
				context.scheduleOpen();
			}
		}

		function handleMouseLeave(event: React.MouseEvent<HTMLButtonElement>) {
			onMouseLeave?.(event);
			if (!event.defaultPrevented) {
				context.scheduleClose();
			}
		}

		function handleFocus(event: React.FocusEvent<HTMLButtonElement>) {
			onFocus?.(event);
			if (!event.defaultPrevented) {
				context.scheduleOpen();
			}
		}

		function handleBlur(event: React.FocusEvent<HTMLButtonElement>) {
			onBlur?.(event);
			if (!event.defaultPrevented) {
				context.clearTimers();
				context.setOpen(false);
			}
		}

		function handleKeyDown(event: React.KeyboardEvent<HTMLButtonElement>) {
			if (event.key === 'Escape') {
				context.clearTimers();
				context.setOpen(false);
			}
			onKeyDown?.(event);
		}

		function setRef(element: HTMLElement | null) {
			context.triggerRef.current = element;
			if (typeof ref === 'function') {
				ref(element as HTMLButtonElement | null);
			} else if (ref) {
				ref.current = element as HTMLButtonElement | null;
			}
		}

		const Comp = asChild ? Slot : 'button';
		const state = getTooltipState(context.open);

		return (
			<Comp
				ref={setRef}
				type={asChild ? type : (type ?? 'button')}
				aria-describedby={context.open ? context.contentId : undefined}
				data-state={state}
				className={asChild ? undefined : `${styles[tooltipStyleKeys.trigger]} ${className}`}
				{...props}
				onMouseEnter={handleMouseEnter}
				onMouseLeave={handleMouseLeave}
				onFocus={handleFocus}
				onBlur={handleBlur}
				onKeyDown={handleKeyDown}>
				{children}
			</Comp>
		);
	},
);
TooltipTrigger.displayName = 'TooltipTrigger';

export interface TooltipContentProps extends React.HTMLAttributes<HTMLDivElement>, TooltipContentBaseProps {
	container?: PortalContainer;
}

const TooltipContent = React.forwardRef<HTMLDivElement, TooltipContentProps>(
	({ className = '', side = 'top', sideOffset = 0, container, style, onPointerEnter, onPointerLeave, children, ...props }, ref) => {
		const { open, triggerRef, contentId, setOpen, scheduleClose, clearTimers } = useTooltipContext();
		const portalContainer = usePortalContainer(container);
		const [position, setPosition] = useState<TooltipPosition | null>(null);
		const contentRef = useRef<HTMLDivElement | null>(null);

		function handlePointerEnter(event: React.PointerEvent<HTMLDivElement>) {
			onPointerEnter?.(event);
			if (!event.defaultPrevented) {
				clearTimers();
				setOpen(true);
			}
		}

		function handlePointerLeave(event: React.PointerEvent<HTMLDivElement>) {
			onPointerLeave?.(event);
			if (!event.defaultPrevented) {
				scheduleClose();
			}
		}

		useLayoutEffect(() => {
			if (!open) {
				return;
			}

			function updatePosition() {
				const trigger = triggerRef.current;
				const content = contentRef.current;
				if (!trigger || !content) {
					return;
				}

				const triggerRect = trigger.getBoundingClientRect();
				const contentSize = { width: content.offsetWidth, height: content.offsetHeight };
				const viewport = { width: window.innerWidth, height: window.innerHeight };
				setPosition(getTooltipPosition({ triggerRect, contentSize, side, sideOffset, viewport }));
			}

			updatePosition();
			window.addEventListener('resize', updatePosition);
			document.addEventListener('scroll', updatePosition, true);

			return () => {
				window.removeEventListener('resize', updatePosition);
				document.removeEventListener('scroll', updatePosition, true);
			};
		}, [open, side, sideOffset, triggerRef]);

		function setRef(element: HTMLDivElement | null) {
			contentRef.current = element;
			if (typeof ref === 'function') {
				ref(element);
			} else if (ref) {
				ref.current = element;
			}
		}

		const state = getTooltipState(open);
		const classes = [styles[tooltipStyleKeys.content], className].filter(Boolean).join(' ');

		const content = (
			<div
				ref={setRef}
				id={contentId}
				role="tooltip"
				data-state={state}
				data-side={side}
				className={classes}
				{...props}
				style={{ ...style, ...(position ? { top: `${position.top}px`, left: `${position.left}px` } : undefined) }}
				onPointerEnter={handlePointerEnter}
				onPointerLeave={handlePointerLeave}>
				{children}
				<span className={styles[tooltipStyleKeys.arrow]} aria-hidden="true" />
			</div>
		);

		if (!open || !portalContainer) {
			return null;
		}

		return createPortal(content, portalContainer);
	},
);
TooltipContent.displayName = 'TooltipContent';

export { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider };
export default Tooltip;
