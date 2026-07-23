import { ReactNode } from 'react';
import { TopBar } from './TopBar';

interface AppLayoutProps {
  children: ReactNode;
}

export function AppLayout({ children }: AppLayoutProps) {
  return (
    <div className="min-h-screen bg-background">
      <TopBar />
      <main className="pt-14 p-4 md:p-6 lg:p-8">
        {children}
      </main>
    </div>
  );
}
