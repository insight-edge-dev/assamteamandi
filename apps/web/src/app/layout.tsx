import type { Metadata } from 'next';
import '@fontsource-variable/outfit';
import '@fontsource-variable/dm-sans';
import '@fontsource-variable/bricolage-grotesque/standard.css';
import '@fontsource-variable/instrument-sans';
import '@fontsource-variable/fraunces/opsz-italic.css';
import './globals.css';
import { PublicChrome } from '../components/public-chrome';
import { SiteFooter, SiteHeader } from '../components/site-layout';
import { isProduction } from '../lib/api';

export const metadata: Metadata = {
  title: 'Assam Tea Mandi | Where tea business connects',
  description:
    'Discover tea companies, explore their catalogs and find your place in the tea industry.',
  metadataBase: new URL(process.env.WEB_BASE_URL ?? 'http://localhost:3000'),
  robots: { index: isProduction(), follow: isProduction() },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      className="scroll-pt-6 scheme-light motion-reduce:scroll-auto"
    >
      <body className="flex min-h-dvh flex-col bg-paper font-sans text-base leading-[1.65] text-forest">
        <PublicChrome>
          <SiteHeader />
        </PublicChrome>
        <main id="main" tabIndex={-1} className="min-w-0 flex-1">
          {children}
        </main>
        <PublicChrome>
          <SiteFooter />
        </PublicChrome>
      </body>
    </html>
  );
}
