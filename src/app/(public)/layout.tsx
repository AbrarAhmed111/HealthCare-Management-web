import { Navbar } from '@/components/public/navbar'
import { Footer } from '@/components/public/footer'

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Navbar />
      <main id="main" className="min-h-[60dvh]">
        {children}
      </main>
      <Footer />
    </>
  )
}
