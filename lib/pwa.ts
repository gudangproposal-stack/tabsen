export const PWA_INSTALL_READY_KEY = 'tabsen:pwa-install-ready'
export const PWA_INSTALL_READY_EVENT = 'tabsen:pwa-install-ready'

export function markPwaInstallPromptReady() {
  if (typeof window === 'undefined') return

  window.localStorage.setItem(PWA_INSTALL_READY_KEY, 'true')
  window.dispatchEvent(new Event(PWA_INSTALL_READY_EVENT))
}