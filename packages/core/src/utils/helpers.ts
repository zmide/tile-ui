/**
 * 生成唯一的 ID
 */
export function generateId(prefix: string = 'tile'): string {
	return `${prefix}-${Math.random().toString(36).substring(2, 9)}`;
}

/**
 * 深度合并对象
 */
export function deepMerge<T extends Record<string, unknown>>(target: T, source: Partial<T>): T {
	const result = { ...target };

	for (const key of Object.keys(source) as Array<Extract<keyof T, string>>) {
		if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
			continue;
		}
		const sourceValue = source[key];
		const targetValue = target[key];
		if (isPlainObject(sourceValue)) {
			const baseTarget = isPlainObject(targetValue) ? targetValue : {};
			result[key] = deepMerge(baseTarget, sourceValue) as T[Extract<keyof T, string>];
		} else {
			result[key] = sourceValue as T[Extract<keyof T, string>];
		}
	}

	return result;
}

/**
 * 格式化字节大小
 */
export function formatBytes(bytes: number, decimals: number = 2): string {
	if (!Number.isFinite(bytes) || bytes <= 0) return '0 Bytes';

	const k = 1024;
	const dm = Math.max(0, decimals);
	const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
	const i = Math.min(Math.floor(Math.log(bytes) / Math.log(k)), sizes.length - 1);

	return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
}

/**
 * 延迟执行
 */
export function delay(ms: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * 检查是否是纯对象
 */
export function isPlainObject(value: unknown): value is Record<string, unknown> {
	if (typeof value !== 'object' || value === null || Array.isArray(value)) {
		return false;
	}
	const proto = Object.getPrototypeOf(value);
	return proto === Object.prototype || proto === null;
}

/**
 * 从对象中提取指定键
 */
export function pick<T extends Record<string, unknown>, K extends keyof T>(obj: T, keys: K[]): Pick<T, K> {
	const result = {} as Pick<T, K>;

	for (const key of keys) {
		if (key in obj) {
			result[key] = obj[key];
		}
	}

	return result;
}

/**
 * 从对象中排除指定键
 */
export function omit<T extends Record<string, unknown>, K extends keyof T>(obj: T, keys: K[]): Omit<T, K> {
	const result = { ...obj };

	for (const key of keys) {
		delete result[key];
	}

	return result;
}

/**
 * 首字母大写
 */
export function capitalize(str: string): string {
	return str.charAt(0).toUpperCase() + str.slice(1);
}
