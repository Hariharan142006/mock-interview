import type { Metadata } from 'next';
import { ThemeProvider } from 'next-themes';
import { ToastProvider } from '@mock/ui';
import { AuthProvider } from '@/stores/auth.store';
import './globals.css';

export const metadata: Metadata = {
  title: 'PlacePrep | Candidate & Faculty Portal',
  description: 'College Placement Mock Interview Platform — Student & Faculty Portal',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="font-sans">
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
          <ToastProvider>
            <AuthProvider>{children}</AuthProvider>
          </ToastProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
