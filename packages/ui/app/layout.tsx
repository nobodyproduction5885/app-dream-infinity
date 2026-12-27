import type { Metadata } from 'next';
import type { ReactNode } from 'react';

import './globals.css';

export const metadata: Metadata = {
  title: 'Dream Infinity — Private Local Journal',
  description: 'Capture and explore fictional dream entries in a private local journal.',
};

/**
 * Document wrapper for the Next.js app router. Applies the shared theme tokens so the
 * child routes can focus on business logic.
 */
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <main>
          <div className="app-container">{children}</div>
        </main>
      </body>
    </html>
  );
}
