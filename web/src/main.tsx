import '@fontsource-variable/anek-latin/wght.css'
import '@fontsource/anek-tamil/tamil-400.css'
import '@fontsource-variable/spline-sans-mono/wght.css'
import './design/tokens.css'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Route, Routes, useLocation } from 'react-router'
import { Footer } from './components/Footer'
import { Header } from './components/Header'
import { HelpPanel } from './components/HelpPanel'
import { OfflineBar } from './components/ui'
import { Home } from './pages/public/Home'
import { NotFound } from './pages/public/NotFound'
import { Track } from './pages/public/Track'

const client = new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 30_000 } } })

function PublicSite() {
  const { pathname, hash } = useLocation()
  useEffect(() => { if (!hash) scrollTo(0, 0) }, [pathname, hash])
  return (
    <>
      <a href="#content" className="sr-only z-50 bg-white px-4 py-3 font-semibold text-trail focus:not-sr-only focus:fixed focus:top-2 focus:left-2">Skip to content</a>
      <Header />
      <OfflineBar />
      <main id="content" tabIndex={-1} className="outline-none">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/track" element={<Track />} />
          <Route path="/track/:trackingNo" element={<Track />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
      <Footer />
      <HelpPanel />
    </>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode><QueryClientProvider client={client}><BrowserRouter><PublicSite /></BrowserRouter></QueryClientProvider></StrictMode>,
)
