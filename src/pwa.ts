export function registerServiceWorker() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return

  void navigator.serviceWorker
    .register(`${import.meta.env.BASE_URL}sw.js`)
    .then(registration => {
      const notifyIfWaiting = () => {
        if (registration.waiting && navigator.serviceWorker.controller) {
          window.dispatchEvent(new Event('meu-ritmo:update-ready'))
        }
      }

      registration.addEventListener('updatefound', () => {
        registration.installing?.addEventListener('statechange', notifyIfWaiting)
      })
      notifyIfWaiting()
    })
    .catch(error => console.warn('Não foi possível preparar o acesso offline.', error))
}

export async function applyServiceWorkerUpdate() {
  const registration = await navigator.serviceWorker?.getRegistration()
  if (!registration?.waiting) return
  navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true })
  registration.waiting.postMessage('ACTIVATE_UPDATE')
}
