'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'
import { PWA_INSTALL_READY_EVENT, PWA_INSTALL_READY_KEY } from '@/lib/pwa'

const subscribeToNoChanges = () => () => {}
const getServerSnapshot = () => false

function subscribeToStandaloneChanges(onChange: () => void) {
  const standaloneQuery = window.matchMedia('(display-mode: standalone)')
  standaloneQuery.addEventListener('change', onChange)
  return () => standaloneQuery.removeEventListener('change', onChange)
}

function getStandaloneSnapshot() {
  const standaloneQuery = window.matchMedia('(display-mode: standalone)')
  const appleStandalone = (navigator as Navigator & { standalone?: boolean }).standalone
  return standaloneQuery.matches || appleStandalone === true
}

function getInAppBrowserSnapshot() {
  return /Instagram|FBAN|FBAV|FB_IAB|WhatsApp/i.test(navigator.userAgent)
}

function getIosSnapshot() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
}

function getMobileBrowserSnapshot() {
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
}

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
}

export default function InstallPwaPrompt() {
  const [isReady, setIsReady] = useState(false)
  const isStandalone = useSyncExternalStore(
    subscribeToStandaloneChanges,
    getStandaloneSnapshot,
    getServerSnapshot,
  )
  const isInAppBrowser = useSyncExternalStore(
    subscribeToNoChanges,
    getInAppBrowserSnapshot,
    getServerSnapshot,
  )
  const isIos = useSyncExternalStore(
    subscribeToNoChanges,
    getIosSnapshot,
    getServerSnapshot,
  )
  const isMobileBrowser = useSyncExternalStore(
    subscribeToNoChanges,
    getMobileBrowserSnapshot,
    getServerSnapshot,
  )
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null)
  const [dismissed, setDismissed] = useState(false)

  useEffect(() => {
    const updateReady = () => {
      setIsReady(window.localStorage.getItem(PWA_INSTALL_READY_KEY) === 'true')
    }
    const onBeforeInstallPrompt = (event: Event) => {
      event.preventDefault()
      setInstallPrompt(event as InstallPromptEvent)
    }
    const onAppInstalled = () => {
      window.localStorage.removeItem(PWA_INSTALL_READY_KEY)
      setIsReady(false)
      setInstallPrompt(null)
    }

    updateReady()
    window.addEventListener(PWA_INSTALL_READY_EVENT, updateReady)
    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt)
    window.addEventListener('appinstalled', onAppInstalled)
    if ('serviceWorker' in navigator) {
      void navigator.serviceWorker.register('/sw.js').catch(() => undefined)
    }

    return () => {
      window.removeEventListener(PWA_INSTALL_READY_EVENT, updateReady)
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt)
      window.removeEventListener('appinstalled', onAppInstalled)
    }
  }, [])

  const installApp = async () => {
    if (!installPrompt) return
    try {
      await installPrompt.prompt()
      const choice = await installPrompt.userChoice
      if (choice.outcome === 'accepted') {
        window.localStorage.removeItem(PWA_INSTALL_READY_KEY)
        setIsReady(false)
      }
    } catch {
      setInstallPrompt(null)
    }
    setInstallPrompt(null)
  }

  if ((!isReady && !installPrompt && !isMobileBrowser) || isStandalone || dismissed) return null

  return (
    <aside
      aria-label="Pasang Tabsen"
      className="mx-auto my-3 w-[calc(100%-1.5rem)] max-w-md rounded-xl border border-slate-200 bg-white p-3 text-slate-900 shadow-md sm:p-4"
    >
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-bold">Akses Tabsen lebih cepat</h2>
          {isInAppBrowser ? (
            <p className="mt-1 text-sm text-slate-600">
              Buka menu browser lalu pilih <strong>Buka di Chrome</strong> atau <strong>Buka di Safari</strong> untuk memasang Tabsen.
            </p>
          ) : isIos ? (
            <ol className="mt-2 list-inside list-decimal space-y-1 text-sm text-slate-600">
              <li>Ketuk tombol Bagikan di Safari.</li>
              <li>Pilih Tambahkan ke Layar Utama.</li>
            </ol>
          ) : installPrompt ? (
            <p className="mt-1 text-sm text-slate-600">Pasang pintasan Tabsen di layar utama.</p>
          ) : (
            <p className="mt-1 text-sm text-slate-600">
              Buka menu browser, lalu pilih <strong>Tambahkan ke layar utama</strong>.
            </p>
          )}
        </div>
        <button
          type="button"
          aria-label="Tutup panduan pemasangan"
          onClick={() => setDismissed(true)}
          className="-mr-1 -mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-xl leading-none text-slate-500 hover:bg-slate-100"
        >
          ×
        </button>
      </div>
      {installPrompt && !isInAppBrowser && !isIos && (
        <button
          type="button"
          onClick={() => void installApp()}
          className="mt-3 min-h-12 w-full rounded-lg bg-[#3DDC84] px-4 py-3 text-sm font-bold text-[#063B24] hover:bg-[#6BE99F]"
        >
          Pasang Tabsen
        </button>
      )}
    </aside>
  )
}