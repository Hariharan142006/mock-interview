import type { Metadata } from 'next';
import { ThemeProvider } from 'next-themes';
import { ToastProvider } from '@mock/ui';
import { AdminAuthProvider } from '@/stores/auth.store';
import './globals.css';

export const metadata: Metadata = {
  title: 'PlacePrep | Super Admin Console',
  description: 'Platform Governance, Question Bank, Rubrics & Round Configuration',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="font-sans">
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
          <ToastProvider>
            <AdminAuthProvider>{children}</AdminAuthProvider>
          </ToastProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
