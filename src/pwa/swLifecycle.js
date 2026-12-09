/**
 * Ciclo de vida do service worker, sem depender do registerSW do plugin: o `registerSW` só recarrega
 * quando a página JÁ era controlada (`isUpdate`), e deixava "Atualizar" sem efeito numa aba aberta sem controller.
 * Aqui a função de atualizar é nossa: manda SKIP_WAITING ao worker em espera e recarrega UMA vez no
 * `controllerchange` — e só depois de a pessoa tocar. O clientsClaim da primeira instalação nunca recarrega.
 *
 * Tudo entra por parâmetro (container, registration, store, reload) para ser testável com fakes.
 */
export function watchRegistration({ container, registration, store, reload }) {
  const announced = new WeakSet();
  let requested = false;
  let reloaded = false;

  const announce = (worker) => {
    if (!worker || announced.has(worker)) return;
    announced.add(worker);
    store.setWaiting(update);
  };

  function update() {
    requested = true;
    const waiting = registration.waiting;
    if (waiting) waiting.postMessage({ type: "SKIP_WAITING" });
    else doReload(); // nada esperando (já assumiu em outra aba): só recarrega.
  }
  function doReload() {
    if (reloaded) return;
    reloaded = true;
    reload();
  }

  container.addEventListener("controllerchange", () => {
    if (requested) doReload();
  });

  const track = (worker) => {
    worker.addEventListener("statechange", () => {
      if (worker.state !== "installed") return;
      // Primeira instalação (sem controller e sem worker ativo anterior): não há o que atualizar.
      if (container.controller || (registration.active && registration.active !== worker)) announce(worker);
    });
  };
  registration.addEventListener("updatefound", () => { if (registration.installing) track(registration.installing); });

  // Já havia um worker esperando quando a página abriu.
  if (registration.waiting) announce(registration.waiting);
  // Ou um worker ainda instalando.
  else if (registration.installing) track(registration.installing);
}
