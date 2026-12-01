import type { Metadata } from 'next';
import './globals.css';
import ErrorReporter from '@/components/ErrorReporter';

export const metadata: Metadata = {
  title: 'NexBD',
  description: 'NexBD — Bangladesh Super App',
  icons: { icon: '/nexbd-icon.png' },
};

// Applies the persisted theme before first paint (no-flash).
const themeInit = `(function(){try{var t=localStorage.getItem('nexbd_theme');if(t==='dark'||t==='light'||t==='auto'){document.documentElement.dataset.theme=t;}}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="bn" suppressHydrationWarning>
      <head />
      <body>
        <script dangerouslySetInnerHTML={{ __html: themeInit }} />
        <ErrorReporter />
        {children}
      </body>
    </html>
  );
}
