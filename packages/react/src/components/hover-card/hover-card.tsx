import React, { createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Slot } from '@radix-ui/react-slot';
import { getHoverCardPosition, getHoverCardState, hoverCardStyleKeys } from '@tile-ui/core';
import type { HoverCardBaseProps, HoverCardContentBaseProps, HoverCardPosition, HoverCardTriggerBaseProps } from '@tile-ui/core';
import { usePortalContainer, type PortalContainer } from '../portal';
import styles from '@tile-ui/styles/scss/components/hover-card.module.scss';

interface HoverCardContextValue {
	open: boolean;
	triggerRef: React.RefObject<HTMLElement | null>;
	contentId: string;
	openDelay: number;
	closeDelay: number;
	setOpen: (open: boolean) => void;
	scheduleOpen: () => void;
	scheduleClose: () => void;
	clearTimers: () => void;
}

const HoverCardContext = createContext<HoverCardContextValue | null>(null);

function useHoverCardContext(): HoverCardContextValue {
	const context = useContext(HoverCardContext);
	if (!context) {
		throw new Error('HoverCard sub-components must be used within <HoverCard>.');
	}
	return context;
}

export interface HoverCardProps extends React.HTMLAttributes<HTMLDivElement>, HoverCardBaseProps {}

const HoverCard = React.forwardRef<HTMLDivElement, HoverCardProps>(
	({ className = '', open, defaultOpen = false, openDelay = 200, closeDelay = 300, onOpenChange, children, ...props }, ref) => {
		const [internalOpen, setInternalOpen] = useState(defaultOpen);
		const isOpen = open !== undefined ? open : internalOpen;
		const triggerRef = useRef<HTMLElement | null>(null);
		const contentId = useId();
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
			}, openDelay);
		}, [clearTimers, openDelay, setOpen]);

		const scheduleClose = useCallback(() => {
			clearTimers();
			closeTimer.current = setTimeout(() => {
				closeTimer.current = null;
				setOpen(false);
			}, closeDelay);
		}, [clearTimers, closeDelay, setOpen]);

		useEffect(() => clearTimers, [clearTimers]);

		return (
			<HoverCardContext.Provider value={{ open: isOpen, triggerRef, contentId, openDelay, closeDelay, setOpen, scheduleOpen, scheduleClose, clearTimers }}>
				<div ref={ref} className={`${styles[hoverCardStyleKeys.root]} ${className}`} {...props}>
					{children}
				</div>
			</HoverCardContext.Provider>
		);
	},
);
HoverCard.displayName = 'HoverCard';

export interface HoverCardTriggerProps extends React.ButtonHTMLAttributes<HTMLButtonElement>, HoverCardTriggerBaseProps {}

const HoverCardTrigger = React.forwardRef<HTMLButtonElement, HoverCardTriggerProps>(
	({ className = '', asChild = false, type, children, onPointerEnter, onPointerLeave, onFocus, onBlur, onKeyDown, ...props }, ref) => {
		const context = useHoverCardContext();

		function handlePointerEnter(event: React.PointerEvent<HTMLButtonElement>) {
			onPointerEnter?.(event);
			if (!event.defaultPrevented) {
				context.scheduleOpen();
			}
		}

		function handlePointerLeave(event: React.PointerEvent<HTMLButtonElement>) {
			onPointerLeave?.(event);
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
				context.scheduleClose();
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
		const state = getHoverCardState(context.open);

		return (
			<Comp
				ref={setRef}
				type={asChild ? type : (type ?? 'button')}
				data-state={state}
				className={asChild ? undefined : `${styles[hoverCardStyleKeys.trigger]} ${className}`}
				{...props}
				onPointerEnter={handlePointerEnter}
				onPointerLeave={handlePointerLeave}
				onFocus={handleFocus}
				onBlur={handleBlur}
				onKeyDown={handleKeyDown}>
				{children}
			</Comp>
		);
	},
);
HoverCardTrigger.displayName = 'HoverCardTrigger';

export interface HoverCardContentProps extends React.HTMLAttributes<HTMLDivElement>, HoverCardContentBaseProps {
	container?: PortalContainer;
}

const HoverCardContent = React.forwardRef<HTMLDivElement, HoverCardContentProps>(
	({ className = '', side = 'bottom', align = 'center', sideOffset = 4, container, style, onPointerEnter, onPointerLeave, children, ...props }, ref) => {
		const { open, triggerRef, contentId, setOpen, scheduleClose, clearTimers } = useHoverCardContext();
		const portalContainer = usePortalContainer(container);
		const [position, setPosition] = useState<HoverCardPosition | null>(null);
		const contentRef = useRef<HTMLDivElement | null>(null);

		function setRef(element: HTMLDivElement | null) {
			contentRef.current = element;
			if (typeof ref === 'function') {
				ref(element);
			} else if (ref) {
				ref.current = element;
			}
		}

		function handlePointerEnter(event: React.PointerEvent<HTMLDivElement>) {
			onPointerEnter?.(event);
			if (!event.defaultPrevented) {
				clearTimers();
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
				setPosition(getHoverCardPosition({ triggerRect, contentSize, side, align, sideOffset, viewport }));
			}

			updatePosition();
			window.addEventListener('resize', updatePosition);
			document.addEventListener('scroll', updatePosition, true);

			return () => {
				window.removeEventListener('resize', updatePosition);
				document.removeEventListener('scroll', updatePosition, true);
			};
		}, [open, side, align, sideOffset, triggerRef]);

		useEffect(() => {
			if (!open) {
				return;
			}

			function handleKeyDown(event: KeyboardEvent) {
				if (event.key === 'Escape') {
					clearTimers();
					setOpen(false);
				}
			}

			document.addEventListener('keydown', handleKeyDown);

			return () => {
				document.removeEventListener('keydown', handleKeyDown);
			};
		}, [open, setOpen, clearTimers]);

		const state = getHoverCardState(open);
		const classes = [styles[hoverCardStyleKeys.content], className].filter(Boolean).join(' ');

		const content = (
			<div
				ref={setRef}
				id={contentId}
				role="dialog"
				aria-modal="false"
				tabIndex={-1}
				data-state={state}
				data-side={side}
				data-align={align}
				className={classes}
				{...props}
				style={{ ...style, ...(position ? { top: `${position.top}px`, left: `${position.left}px` } : undefined) }}
				onPointerEnter={handlePointerEnter}
				onPointerLeave={handlePointerLeave}>
				{children}
			</div>
		);

		if (!open || !portalContainer) {
			return null;
		}

		return createPortal(content, portalContainer);
	},
);
HoverCardContent.displayName = 'HoverCardContent';

export { HoverCard, HoverCardTrigger, HoverCardContent };
export default HoverCard;
