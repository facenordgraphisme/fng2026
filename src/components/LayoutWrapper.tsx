'use client'

import { usePathname } from 'next/navigation'
import { Sidebar } from './Header'
import Footer from './Footer'
import Motion from './site/Motion'

export default function LayoutWrapper({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()

  if (pathname?.startsWith('/studio')) {
    return <main className="h-screen w-full">{children}</main>
  }

  if (pathname === '/') {
    return (
      <>
        {/* La barre passe au-dessus de la carte : la scène 3D garde toute la largeur. */}
        <div className="dark">
          <Sidebar overlay />
        </div>
        <main className="w-full">
          {children}
          <div className="bg-[#032a33] md:pl-24">
            <Footer />
          </div>
        </main>
      </>
    )
  }

  return (
    <>
      <Sidebar />
      <main className="fn-light relative z-10 min-h-screen w-full min-w-0 flex-grow overflow-x-clip pt-20 md:pl-24 md:pt-0">
        {/* Le fond de la page : du blanc au turquoise, avec ses taches de lumière. */}
        <div aria-hidden="true" className="fn-atmo"><i /><i /><i /><b /><b /><b /></div>
        <Motion />
        {children}
        <Footer />
      </main>
    </>
  )
}
