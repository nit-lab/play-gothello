// This module is served under releases/<release>/.
const release = new URL("./", import.meta.url).pathname.split("/").at(-2);
const scope = new URL("../../", import.meta.url);

export function watchForUpdates(onUpdate) {
  if (!("serviceWorker" in navigator)) return;
  const workers = navigator.serviceWorker;
  const readRelease = () => workers.controller?.postMessage("gothello-release");
  workers.addEventListener("controllerchange", readRelease);
  workers.addEventListener("message", event => {
    const version = event.data?.gothelloRelease;
    if (event.source === workers.controller && typeof version === "string") {
      onUpdate?.(version === release ? null : version);
    }
  });

  workers.register(new URL("sw.js", scope), { updateViaCache: "none" }).then(registration => {
    const check = () => {
      readRelease();
      void registration.update().catch(() => {
        // A network failure leaves the last complete release active.
      });
    };
    check();
    window.addEventListener("online", check);
    window.addEventListener("pageshow", event => {
      if (event.persisted) check();
    });
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") check();
    });
  }).catch(() => {
    // The game can run online when Service Workers are unavailable.
  });
}
