import '@fontsource-variable/anek-latin/wght.css'
import '@fontsource/anek-tamil/tamil-400.css'
import '@fontsource-variable/spline-sans-mono/wght.css'
import './design/tokens.css'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { lazy, StrictMode, Suspense, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Route, Routes, useLocation } from 'react-router'
import { Footer } from './components/Footer'
import { Header } from './components/Header'
import { HelpPanel } from './components/HelpPanel'
import { OfflineBar } from './components/ui'
import pages from './content/pages.json'
import { Home } from './pages/public/Home'

// Home comes with the first download. Every other page is loaded when it is opened.
const page = <K extends string>(load: () => Promise<Record<K, React.ComponentType>>, name: K) => lazy(() => load().then((m) => ({ default: m[name] })))
const Track = page(() => import('./pages/public/Track'), 'Track')
const Send = page(() => import('./pages/public/Send'), 'Send')
const Label = page(() => import('./pages/public/Label'), 'Label')
const Services = page(() => import('./pages/public/Services'), 'Services')
const Prices = page(() => import('./pages/public/Prices'), 'Prices')
const Locations = page(() => import('./pages/public/Locations'), 'Locations')
const Location = page(() => import('./pages/public/Locations'), 'Location')
const Help = page(() => import('./pages/public/Help'), 'Help')
const HelpArticle = page(() => import('./pages/public/Help'), 'HelpArticle')
const About = page(() => import('./pages/public/About'), 'About')
const Privacy = page(() => import('./pages/public/Legal'), 'Privacy')
const Terms = page(() => import('./pages/public/Legal'), 'Terms')
const Accessibility = page(() => import('./pages/public/Legal'), 'Accessibility')
const NotFound = page(() => import('./pages/public/NotFound'), 'NotFound')

const StaffApp = page(() => import('./pages/staff/StaffApp'), 'StaffApp')

const client = new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 30_000 } } })

function PublicSite() {
  const { pathname, hash } = useLocation()
  useEffect(() => {
    dispatchEvent(new Event('tadam-page'))
    const about = (pages as Record<string, { description: string }>)[`/${pathname.split('/')[1]}`]
    document.querySelector('meta[name=description]')?.setAttribute('content', about?.description ?? '')
    if (!hash) { scrollTo(0, 0); return }
    // The section may appear only after its data has arrived.
    let tries = 0
    const timer = setInterval(() => {
      const id = hash.slice(1)
      const place = [document.getElementById(`${id}-phone`), document.getElementById(id)].find((e) => e?.offsetParent)
      if (place) place.scrollIntoView()
      if (place || ++tries > 40) clearInterval(timer)
    }, 50)
    return () => clearInterval(timer)
  }, [pathname, hash])
  return (
    <>
      <a href="#content" className="sr-only z-50 bg-white px-4 py-3 font-semibold text-trail focus:not-sr-only focus:fixed focus:top-2 focus:left-2">Skip to content</a>
      <Header />
      <OfflineBar />
      <main id="content" tabIndex={-1} className="outline-none">
        <Suspense fallback={<div className="min-h-screen" />}><Routes>
          <Route path="/" element={<Home />} />
          <Route path="/track" element={<Track />} />
          <Route path="/track/:trackingNo" element={<Track />} />
          <Route path="/send" element={<Send />} />
          <Route path="/label/:trackingNo" element={<Label />} />
          <Route path="/services" element={<Services />} />
          <Route path="/prices" element={<Prices />} />
          <Route path="/locations" element={<Locations />} />
          <Route path="/locations/:code" element={<Location />} />
          <Route path="/help" element={<Help />} />
          <Route path="/help/:slug" element={<HelpArticle />} />
          <Route path="/about" element={<About />} />
          <Route path="/privacy" element={<Privacy />} />
          <Route path="/terms" element={<Terms />} />
          <Route path="/accessibility" element={<Accessibility />} />
          <Route path="*" element={<NotFound />} />
        </Routes></Suspense>
      </main>
      <Footer />
      <HelpPanel />
    </>
  )
}

document.querySelector('title')?.remove() // each page draws its own from here on
createRoot(document.getElementById('root')!).render(
  <StrictMode><QueryClientProvider client={client}><BrowserRouter>
    <Routes>
      <Route path="/staff/*" element={<Suspense fallback={<div className="min-h-screen bg-mist" />}><StaffApp /></Suspense>} />
      <Route path="*" element={<PublicSite />} />
    </Routes>
  </BrowserRouter></QueryClientProvider></StrictMode>,
)
