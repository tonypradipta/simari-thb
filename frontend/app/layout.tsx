import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import { Inter } from 'next/font/google'
import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { StoreProvider } from '@/lib/store'
import './globals.css'

const _inter = Inter({ subsets: ['latin'] })

export const metadata: Metadata = {
  title: {
    default: 'SIMARI THB – Sistem Informasi Manajemen Risiko',
    template: '%s | SIMARI THB',
  },
  description:
    'SIMARI THB: Sistem Informasi Manajemen Risiko Perumda Air Minum Tirta Hita Buleleng untuk identifikasi, penilaian, perlakuan, monitoring, dan pelaporan risiko.',
  applicationName: 'SIMARI THB',
  icons: {
    icon: '/images/logo-thb.png',
    apple: '/images/logo-thb.png',
  },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  colorScheme: 'light',
  themeColor: '#102d50',
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id" className="bg-background">
      <body className="font-sans antialiased">
        <StoreProvider>
          <TooltipProvider>{children}</TooltipProvider>
        </StoreProvider>
        <Toaster richColors position="top-right" />
        {process.env.NODE_ENV === 'production' && <Analytics />}
      </body>
    </html>
  )
}
