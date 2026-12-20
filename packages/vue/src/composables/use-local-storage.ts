import { ref, watch, onMounted, type Ref } from 'vue';

function createStorageComposable<T>(kind: 'localStorage' | 'sessionStorage', key: string, defaultValue: T): Ref<T> {
	const data = ref(defaultValue) as Ref<T>;
	let syncingFromStorage = false;

	function read() {
		if (typeof window === 'undefined') return;
		try {
			const item = window[kind].getItem(key);
			if (item !== null) {
				syncingFromStorage = true;
				data.value = JSON.parse(item);
				syncingFromStorage = false;
			}
		} catch (error) {
			syncingFromStorage = false;
			console.warn(`Error reading ${kind} key "${key}":`, error);
		}
	}

	function write(value: T) {
		try {
			if (typeof window !== 'undefined') {
				const serialized = JSON.stringify(value);
				if (serialized === undefined) {
					window[kind].removeItem(key);
				} else {
					window[kind].setItem(key, serialized);
				}
			}
		} catch (error) {
			console.warn(`Error setting ${kind} key "${key}":`, error);
		}
	}

	onMounted(() => {
		read();
	});

	watch(
		data,
		(newValue: T) => {
			if (syncingFromStorage) return;
			write(newValue);
		},
		{ deep: true },
	);

	return data;
}

/**
 * 使用本地存储的 composable
 */
export function useLocalStorage<T>(key: string, defaultValue: T): Ref<T> {
	return createStorageComposable('localStorage', key, defaultValue);
}

/**
 * 使用会话存储的 composable
 */
export function useSessionStorage<T>(key: string, defaultValue: T): Ref<T> {
	return createStorageComposable('sessionStorage', key, defaultValue);
}
