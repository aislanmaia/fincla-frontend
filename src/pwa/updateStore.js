/**
 * Estado "há versão nova esperando". O snapshot é um número de versão (0 = nada esperando): cada
 * service worker diferente que chega incrementa, e é isso que faz o aviso reaparecer depois de "Agora não".
 */
export function createUpdateStore() {
  let version = 0;
  let updater = null;
  const listeners = new Set();
  const emit = () => listeners.forEach((l) => l());
  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getSnapshot: () => version,
    /** `update` aplica a versão nova (SKIP_WAITING + recarrega uma vez). */
    setWaiting(update) {
      updater = update;
      version += 1;
      emit();
    },
    apply() {
      return updater?.();
    },
  };
}

export const updateStore = createUpdateStore();
