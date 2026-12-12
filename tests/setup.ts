import '@testing-library/jest-dom';

function createStoragePolyfill(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

if (typeof window !== 'undefined') {
  let hasWorkingStorage = false;
  try {
    hasWorkingStorage =
      typeof window.localStorage !== 'undefined' &&
      typeof window.localStorage.getItem === 'function' &&
      typeof window.localStorage.setItem === 'function' &&
      typeof window.localStorage.clear === 'function';
  } catch {
    hasWorkingStorage = false;
  }

  if (!hasWorkingStorage) {
    const polyfill = createStoragePolyfill();
    Object.defineProperty(window, 'localStorage', {
      value: polyfill,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, 'localStorage', {
      value: polyfill,
      configurable: true,
      writable: true,
    });
  }
}
