import { useSyncExternalStore } from 'react';

export interface Store<T> {
  get(): T;
  set(patch: Partial<T> | ((s: T) => Partial<T>)): void;
  replace(next: T): void;
  subscribe(fn: () => void): () => void;
}

export function createStore<T extends object>(initial: T): Store<T> {
  let state = initial;
  const subs = new Set<() => void>();
  const emit = () => subs.forEach((f) => f());
  return {
    get: () => state,
    set(patch) {
      const p = typeof patch === 'function' ? patch(state) : patch;
      let changed = false;
      for (const k of Object.keys(p) as (keyof T)[]) {
        if (!Object.is(state[k], p[k])) {
          changed = true;
          break;
        }
      }
      if (!changed) return;
      state = { ...state, ...p };
      emit();
    },
    replace(next) {
      state = next;
      emit();
    },
    subscribe(fn) {
      subs.add(fn);
      return () => subs.delete(fn);
    },
  };
}

/** Selector must return a primitive or an existing object reference (never a fresh array/object). */
export function useStore<T extends object, S>(store: Store<T>, selector: (s: T) => S): S {
  return useSyncExternalStore(store.subscribe, () => selector(store.get()));
}

export function persistedStore<T extends object>(key: string, initial: T): Store<T> {
  let start = initial;
  try {
    const raw = localStorage.getItem(key);
    if (raw) start = { ...initial, ...(JSON.parse(raw) as Partial<T>) };
  } catch {
    /* ignore corrupt or unavailable storage */
  }
  const store = createStore<T>(start);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const flush = () => {
    try {
      localStorage.setItem(key, JSON.stringify(store.get()));
    } catch {
      /* storage full or blocked */
    }
  };
  store.subscribe(() => {
    clearTimeout(timer);
    timer = setTimeout(flush, 300);
  });
  if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', flush);
  }
  return store;
}
