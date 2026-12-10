import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { ErrorBoundary } from './components/ErrorBoundary'
import { CareLabelPage } from './screens/CareLabelPage'

// QR Code da etiqueta: página pública, sem senha e sem abrir os dados do ateliê
const isLabel = window.location.hash.startsWith('#/etiqueta')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      {isLabel ? <CareLabelPage hash={window.location.hash} /> : <App />}
    </ErrorBoundary>
  </StrictMode>,
)
