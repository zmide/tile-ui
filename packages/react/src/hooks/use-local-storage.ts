import { useState, useCallback, useEffect, useRef } from 'react';

/**
 * 存储键的类型
 */
type StorageKey = string;

function resolveDefaultValue<T>(defaultValue: T | (() => T)): T {
	return typeof defaultValue === 'function' ? (defaultValue as () => T)() : defaultValue;
}

function readStorage<T>(kind: 'localStorage' | 'sessionStorage', key: StorageKey, defaultValue: T | (() => T)): T {
	if (typeof window === 'undefined') {
		return resolveDefaultValue(defaultValue);
	}

	try {
		const item = window[kind].getItem(key);
		if (item === null) {
			return resolveDefaultValue(defaultValue);
		}
		return JSON.parse(item);
	} catch (error) {
		console.warn(`Error reading ${kind} key "${key}":`, error);
		return resolveDefaultValue(defaultValue);
	}
}

function writeStorage<T>(kind: 'localStorage' | 'sessionStorage', key: StorageKey, value: T) {
	if (typeof window === 'undefined') {
		return;
	}

	try {
		const serialized = JSON.stringify(value);
		if (serialized === undefined) {
			window[kind].removeItem(key);
		} else {
			window[kind].setItem(key, serialized);
		}
	} catch (error) {
		console.warn(`Error setting ${kind} key "${key}":`, error);
	}
}

/**
 * 使用本地存储的 hook
 * @param key - 存储键名
 * @param defaultValue - 默认值
 * @returns [值, 设置值的函数]
 */
export function useLocalStorage<T>(key: StorageKey, defaultValue: T | (() => T) = '' as T): [T, (value: T | ((prev: T) => T)) => void] {
	const defaultValueRef = useRef(defaultValue);
	defaultValueRef.current = defaultValue;
	const initialKeyRef = useRef(key);

	const [storedValue, setStoredValue] = useState<T>(() => readStorage('localStorage', key, defaultValue));

	useEffect(() => {
		if (initialKeyRef.current === key) {
			return;
		}
		initialKeyRef.current = key;
		setStoredValue(readStorage('localStorage', key, defaultValueRef.current));
	}, [key]);

	const setValue = useCallback(
		(value: T | ((prev: T) => T)) => {
			setStoredValue((prev) => {
				const valueToStore = typeof value === 'function' ? (value as (previous: T) => T)(prev) : value;
				writeStorage('localStorage', key, valueToStore);
				return valueToStore;
			});
		},
		[key],
	);

	return [storedValue, setValue];
}

/**
 * 使用会话存储的 hook
 */
export function useSessionStorage<T>(key: StorageKey, defaultValue: T | (() => T) = '' as T): [T, (value: T | ((prev: T) => T)) => void] {
	const defaultValueRef = useRef(defaultValue);
	defaultValueRef.current = defaultValue;
	const initialKeyRef = useRef(key);

	const [storedValue, setStoredValue] = useState<T>(() => readStorage('sessionStorage', key, defaultValue));

	useEffect(() => {
		if (initialKeyRef.current === key) {
			return;
		}
		initialKeyRef.current = key;
		setStoredValue(readStorage('sessionStorage', key, defaultValueRef.current));
	}, [key]);

	const setValue = useCallback(
		(value: T | ((prev: T) => T)) => {
			setStoredValue((prev) => {
				const valueToStore = typeof value === 'function' ? (value as (previous: T) => T)(prev) : value;
				writeStorage('sessionStorage', key, valueToStore);
				return valueToStore;
			});
		},
		[key],
	);

	return [storedValue, setValue];
}
