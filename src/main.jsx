import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Capacitor } from '@capacitor/core'
import { initOtaUpdates } from './utils/otaUpdater'
import { preRegisterDeviceTokenOnBoot } from './utils/pushNotifications'
import './index.css'
import App from './App.jsx'

// Over-the-air updates for BuildCity Customer and Partner apps
if (Capacitor.isNativePlatform()) {
  preRegisterDeviceTokenOnBoot().catch(() => {})
  initOtaUpdates().catch(() => {})
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
