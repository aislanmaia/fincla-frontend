/** Estado "há versão nova esperando", alimentado pelo registro do service worker. */
let needRefresh = false;
let updater = null;
const listeners = new Set();
const emit = () => listeners.forEach((l) => l());

export const updateStore = {
  subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  getSnapshot: () => needRefresh,
  /** `update` aplica a versão nova (skipWaiting + recarrega). */
  setWaiting(update) {
    updater = update;
    needRefresh = true;
    emit();
  },
  apply() {
    return updater?.();
  },
};
