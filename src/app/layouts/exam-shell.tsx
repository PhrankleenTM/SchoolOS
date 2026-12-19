import { useEffect, useState } from 'react';
import { Outlet } from 'react-router-dom';
import { cn } from '../../lib/cn';

export function ExamShell() {
  const [online, setOnline] = useState(() => navigator.onLine);

  useEffect(() => {
    const goOnline = () => setOnline(true);
    const goOffline = () => setOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="flex h-14 items-center justify-between gap-3 border-b border-border bg-card px-4">
        <div className="flex items-center gap-2 text-sm font-medium">
          <img
            src="/brand/product/cbt-exam-badge-light.svg"
            alt="CBT exam room"
            className="h-9 w-auto"
          />
        </div>
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <span
              className={cn(
                'size-2 rounded-full',
                online ? 'bg-primary' : 'bg-destructive',
              )}
              aria-hidden="true"
            />
            {online ? 'Online' : 'Offline, answers saved locally'}
          </span>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col p-4 sm:p-6">
        <div className="animate-page">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
