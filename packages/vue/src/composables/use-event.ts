import { ref, onMounted, onUnmounted } from 'vue';
import type { Ref } from 'vue';

/**
 * 复制到剪贴板的 composable
 */
export function useCopyToClipboard(timeout = 2000) {
	const copied = ref(false);
	const error = ref<Error | null>(null);
	let timer: ReturnType<typeof setTimeout> | null = null;
	let generation = 0;
	let disposed = false;

	onUnmounted(() => {
		disposed = true;
		generation += 1;
		if (timer) {
			clearTimeout(timer);
			timer = null;
		}
	});

	async function copy(text: string): Promise<boolean> {
		const operation = ++generation;
		if (timer) {
			clearTimeout(timer);
			timer = null;
		}

		if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) {
			if (!disposed && operation === generation) {
				error.value = new Error('Clipboard API not available');
				copied.value = false;
			}
			return false;
		}

		try {
			await navigator.clipboard.writeText(text);
			if (disposed || operation !== generation) {
				return true;
			}
			copied.value = true;
			error.value = null;

			if (timeout) {
				timer = setTimeout(() => {
					if (disposed || operation !== generation) {
						return;
					}
					timer = null;
					copied.value = false;
					error.value = null;
				}, timeout);
			}

			return true;
		} catch (err) {
			if (!disposed && operation === generation) {
				error.value = err instanceof Error ? err : new Error('Failed to copy');
				copied.value = false;
			}
			return false;
		}
	}

	return { copy, copied, error };
}

/**
 * 点击外部触发的 composable
 */
export function useClickOutside<T extends HTMLElement = HTMLElement>(callback: () => void): Ref<T | null> {
	const elementRef = ref<T | null>(null) as Ref<T | null>;
	let cleanup: (() => void) | null = null;

	onMounted(() => {
		const handleClick = (event: MouseEvent | TouchEvent) => {
			if (elementRef.value && !elementRef.value.contains(event.target as Node)) {
				callback();
			}
		};

		document.addEventListener('mousedown', handleClick);
		document.addEventListener('touchstart', handleClick, { passive: true });

		cleanup = () => {
			document.removeEventListener('mousedown', handleClick);
			document.removeEventListener('touchstart', handleClick);
		};
	});

	onUnmounted(() => {
		cleanup?.();
		cleanup = null;
	});

	return elementRef;
}

/**
 * 键盘事件 composable
 */
export function useKeyPress(targetKey: string, callback: () => void): void {
	let cleanup: (() => void) | null = null;

	onMounted(() => {
		const handleKeyPress = (event: KeyboardEvent) => {
			if (event.key === targetKey) {
				callback();
			}
		};

		window.addEventListener('keydown', handleKeyPress);

		cleanup = () => {
			window.removeEventListener('keydown', handleKeyPress);
		};
	});

	onUnmounted(() => {
		cleanup?.();
		cleanup = null;
	});
}

/**
 * 鼠标位置 composable
 */
export function useMousePosition() {
	const x = ref(0);
	const y = ref(0);
	let cleanup: (() => void) | null = null;

	onMounted(() => {
		const handleMouseMove = (event: MouseEvent) => {
			x.value = event.clientX;
			y.value = event.clientY;
		};

		window.addEventListener('mousemove', handleMouseMove);

		cleanup = () => {
			window.removeEventListener('mousemove', handleMouseMove);
		};
	});

	onUnmounted(() => {
		cleanup?.();
		cleanup = null;
	});

	return { x, y };
}
