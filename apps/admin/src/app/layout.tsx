import type { Metadata } from 'next';
import '@fontsource-variable/outfit';
import '@fontsource-variable/dm-sans';
import '@fontsource-variable/bricolage-grotesque/standard.css';
import '@fontsource-variable/instrument-sans';
import './globals.css';

export const metadata: Metadata = {
  title: 'Operations | Assam Tea Mandi',
  description: 'Private Assam Tea Mandi platform operations.',
  robots: { index: false, follow: false },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="min-h-dvh bg-paper font-sans text-forest">
        {children}
      </body>
    </html>
  );
}
