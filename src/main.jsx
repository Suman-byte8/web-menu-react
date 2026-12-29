import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// Base rules Locomotive Scroll / Lenis needs (tiny); the library itself loads lazily (lib/smoothScroll.js).
import 'locomotive-scroll/locomotive-scroll.css'
import './index.css'
import App from './App.jsx'

// Menu tools for AI agents built into the browser; other visitors download nothing.
if (window.toolManager || navigator.modelContext) {
  import('./lib/webmcp.js').then(({ registerWebMcpTools }) => registerWebMcpTools())
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
