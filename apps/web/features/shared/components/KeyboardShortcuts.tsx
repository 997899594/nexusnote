'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export function useKeyboardShortcuts() {
  const router = useRouter();

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const isMac = navigator.platform.toUpperCase().indexOf('MAC') >= 0;
      const cmdOrCtrl = isMac ? e.metaKey : e.ctrlKey;

      // Cmd/Ctrl + K - Command Palette
      if (cmdOrCtrl && e.key === 'k') {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent('open-command-palette'));
      }

      // Cmd/Ctrl + N - New Document
      if (cmdOrCtrl && e.key === 'n') {
        e.preventDefault();
        router.push('/editor/new');
      }

      // Cmd/Ctrl + L - Create Course
      if (cmdOrCtrl && e.key === 'l') {
        e.preventDefault();
        router.push('/create');
      }

      // Cmd/Ctrl + R - Review
      if (cmdOrCtrl && e.key === 'r') {
        e.preventDefault();
        router.push('/review');
      }

      // Cmd/Ctrl + , - Settings
      if (cmdOrCtrl && e.key === ',') {
        e.preventDefault();
        router.push('/settings');
      }

      // Escape - Close modals/panels
      if (e.key === 'Escape') {
        window.dispatchEvent(new CustomEvent('close-all-modals'));
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [router]);
}

// Provider component
export function KeyboardShortcutsProvider({ children }: { children: React.ReactNode }) {
  useKeyboardShortcuts();
  return <>{children}</>;
}
