# NexusNote UI Redesign V2 Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Redesign NexusNote's core pages with a Command-First Hub approach: minimalist full-screen layout, no fixed navigation, Cmd+K command palette as primary navigation, Linear/Vercel-style cold visual language.

**Architecture:**
1. Replace fixed sidebar with command palette-driven navigation
2. Create 720px centered content layout across all pages
3. Implement context-aware home page with smart input
4. Migrate to zinc-based cold color palette
5. Add global keyboard shortcuts and proper animations

**Tech Stack:** React 19, Next.js 16 App Router, Tailwind CSS, Framer Motion, Radix UI Command (new), Tiptap v3 (existing)

---

## Phase 1: Foundation — Color, Typography, Global Styles

### Task 1: Update Color Palette to Zinc (Cold/Neutral)

**Files:**
- Modify: `apps/web/tailwind.config.ts`
- Modify: `apps/web/app/globals.css`

**Step 1: Modify tailwind.config.ts color system**

Replace purple-based primary with zinc-neutral system:

```typescript
// In tailwind.config.ts, replace the colors.extend section:
colors: {
  border: "hsl(var(--border))",
  input: "hsl(var(--input))",
  ring: "hsl(var(--ring))",
  background: "hsl(var(--background))",
  foreground: "hsl(var(--foreground))",
  primary: {
    DEFAULT: "hsl(var(--primary))",
    foreground: "hsl(var(--primary-foreground))",
  },
  secondary: {
    DEFAULT: "hsl(var(--secondary))",
    foreground: "hsl(var(--secondary-foreground))",
  },
  muted: {
    DEFAULT: "hsl(var(--muted))",
    foreground: "hsl(var(--muted-foreground))",
  },
  accent: {
    DEFAULT: "hsl(var(--accent))",
    foreground: "hsl(var(--accent-foreground))",
  },
  // Keep existing zinc scale for direct usage
}
```

**Step 2: Update globals.css CSS variables**

Replace with zinc-based cold palette:

```css
/* Light mode */
:root {
  --background: 0 0% 100%;           /* white */
  --foreground: 240 10% 3.9%;        /* zinc-900 */
  --muted: 240 4.8% 95.9%;           /* zinc-50 */
  --muted-foreground: 240 3.8% 46.1%; /* zinc-500 */
  --card: 0 0% 100%;                 /* white */
  --card-foreground: 240 10% 3.9%;   /* zinc-900 */
  --border: 240 5.9% 90%;            /* zinc-200 */
  --input: 240 5.9% 90%;             /* zinc-200 */
  --primary: 217 91% 60%;            /* blue-500 */
  --primary-foreground: 0 0% 100%;    /* white */
  --secondary: 240 4.8% 95.9%;       /* zinc-50 */
  --secondary-foreground: 240 5.9% 10%; /* zinc-800 */
  --accent: 240 4.8% 95.9%;          /* zinc-50 */
  --accent-foreground: 240 5.9% 10%; /* zinc-800 */
  --ring: 217 91% 60%;               /* blue-500 */
  --radius: 0.5rem;
}

/* Dark mode */
.dark {
  --background: 240 10% 3.9%;        /* zinc-950 */
  --foreground: 0 0% 98%;            /* zinc-100 */
  --muted: 240 3.7% 15.9%;           /* zinc-900 */
  --muted-foreground: 240 5% 64.9%;  /* zinc-400 */
  --card: 240 10% 3.9%;              /* zinc-950 */
  --card-foreground: 0 0% 98%;       /* zinc-100 */
  --border: 240 3.7% 15.9%;          /* zinc-800 */
  --input: 240 3.7% 15.9%;           /* zinc-800 */
  --primary: 217 91% 65%;            /* blue-400 */
  --primary-foreground: 240 5.9% 10%; /* zinc-950 */
  --secondary: 240 3.7% 15.9%;       /* zinc-900 */
  --secondary-foreground: 0 0% 98%;  /* zinc-100 */
  --accent: 240 3.7% 15.9%;          /* zinc-900 */
  --accent-foreground: 0 0% 98%;     /* zinc-100 */
  --ring: 217 91% 65%;               /* blue-400 */
}
```

**Step 3: Add content max-width utility class**

```css
/* In globals.css */
.content-container {
  max-width: 720px;
  margin-left: auto;
  margin-right: auto;
  padding-left: 1rem;
  padding-right: 1rem;
}

@media (min-width: 768px) {
  .content-container {
    padding-left: 2rem;
    padding-right: 2rem;
  }
}
```

**Step 4: Commit**

```bash
git add apps/web/tailwind.config.ts apps/web/app/globals.css
git commit -m "refactor(ui): migrate to zinc-based cold color palette"
```

---

### Task 2: Add Radix UI Command Package

**Files:**
- Modify: `apps/web/package.json`

**Step 1: Add Radix UI Command dependency**

```bash
cd apps/web && pnpm add @radix-ui/react-command-dialog
```

**Step 2: Commit**

```bash
git add apps/web/package.json apps/web/pnpm-lock.yaml
git commit -m "chore: add @radix-ui/react-command-dialog for command palette"
```

---

### Task 3: Create Global Keyboard Shortcut Provider

**Files:**
- Create: `apps/web/features/shared/components/KeyboardShortcuts.tsx`
- Create: `apps/web/features/shared/lib/shortcuts.ts`

**Step 1: Create shortcuts configuration**

```typescript
// apps/web/features/shared/lib/shortcuts.ts
export interface Shortcut {
  key: string;
  cmd?: boolean;
  ctrl?: boolean;
  shift?: boolean;
  action: () => void;
  description: string;
  global?: boolean;
}

export const globalShortcuts: Shortcut[] = [
  { key: 'k', cmd: true, action: () => {}, description: '命令面板', global: true },
  { key: 'n', cmd: true, action: () => {}, description: '新建文档', global: true },
  { key: 'l', cmd: true, action: () => {}, description: '创建课程', global: true },
  { key: 'r', cmd: true, action: () => {}, description: '开始复习', global: true },
  { key: ',', cmd: true, action: () => {}, description: '设置', global: true },
];
```

**Step 2: Create keyboard hook**

```typescript
// apps/web/features/shared/components/KeyboardShortcuts.tsx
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
```

**Step 3: Commit**

```bash
git add apps/web/features/shared/components/KeyboardShortcuts.tsx apps/web/features/shared/lib/shortcuts.ts
git commit -m "feat(ui): add global keyboard shortcuts system"
```

---

## Phase 2: Root Layout — Remove Fixed Sidebar

### Task 4: Update Root Layout to Remove Sidebar

**Files:**
- Modify: `apps/web/app/layout.tsx`

**Step 1: Simplify root layout**

Remove AppSidebar and MobileNav, add KeyboardShortcuts provider:

```typescript
// apps/web/app/layout.tsx
import './globals.css';
import { Inter } from 'next/font/google';
import { PWAProvider } from '@/features/shared/components/pwa/PWAProvider';
import { SessionProvider } from '@/features/shared/components/SessionProvider';
import { ThemeProvider } from '@/features/shared/components/layout/ThemeProvider';
import { Toaster } from '@/features/shared/components/ui/toast';
import { KeyboardShortcutsProvider } from '@/features/shared/components/KeyboardShortcuts';

const inter = Inter({ subsets: ['latin'] });

export const metadata = {
  title: 'NexusNote - AI 驱动的第二大脑',
  description: '智能学习与知识管理平台',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <body className={inter.className}>
        <PWAProvider>
          <SessionProvider>
            <ThemeProvider attribute="class" defaultTheme="light" enableSystem>
              <KeyboardShortcutsProvider>
                <div className="min-h-screen bg-background text-foreground">
                  {children}
                </div>
                <CommandPalette />
                <Toaster />
              </KeyboardShortcutsProvider>
            </ThemeProvider>
          </SessionProvider>
        </PWAProvider>
      </body>
    </html>
  );
}
```

**Step 2: Commit**

```bash
git add apps/web/app/layout.tsx
git commit -m "refactor(ui): remove fixed sidebar from root layout"
```

---

### Task 5: Create Command Palette Component

**Files:**
- Create: `apps/web/features/shared/components/CommandPalette.tsx`
- Create: `apps/web/features/shared/components/ui/command-dialog.tsx`

**Step 1: Create command dialog primitive**

```typescript
// apps/web/features/shared/components/ui/command-dialog.tsx
'use client';

import * as React from 'react';
import { Command as CommandPrimitive } from 'cmdk';
import { Search } from 'lucide-react';
import { cn } from '@/lib/utils';

const Command = React.forwardRef<
  React.ElementRef<typeof CommandPrimitive>,
  React.ComponentPropsWithoutRef<typeof CommandPrimitive>
>(({ className, ...props }, ref) => (
  <CommandPrimitive
    ref={ref}
    className={cn(
      'flex h-full w-full flex-col overflow-hidden rounded-md bg-popover text-popover-foreground',
      className
    )}
    {...props}
  />
));
Command.displayName = CommandPrimitive.displayName;

const CommandInput = React.forwardRef<
  React.ElementRef<typeof CommandPrimitive.Input>,
  React.ComponentPropsWithoutRef<typeof CommandPrimitive.Input>
>(({ className, ...props }, ref) => (
  <div className="flex items-center border-b px-3">
    <Search className="mr-2 h-4 w-4 shrink-0 opacity-50" />
    <CommandPrimitive.Input
      ref={ref}
      className={cn(
        'flex h-10 w-full rounded-md bg-transparent py-3 text-sm outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50',
        className
      )}
      {...props}
    />
  </div>
));
CommandInput.displayName = CommandPrimitive.Input.displayName;

const CommandList = React.forwardRef<
  React.ElementRef<typeof CommandPrimitive.List>,
  React.ComponentPropsWithoutRef<typeof CommandPrimitive.List>
>(({ className, ...props }, ref) => (
  <CommandPrimitive.List
    ref={ref}
    className={cn('max-h-[300px] overflow-y-auto overflow-x-hidden p-1', className)}
    {...props}
  />
));
CommandList.displayName = CommandPrimitive.List.displayName;

const CommandEmpty = React.forwardRef<
  React.ElementRef<typeof CommandPrimitive.Empty>,
  React.ComponentPropsWithoutRef<typeof CommandPrimitive.Empty>
>((props, ref) => (
  <CommandPrimitive.Empty
    ref={ref}
    className="py-6 text-center text-sm text-muted-foreground"
    {...props}
  />
));
CommandEmpty.displayName = CommandPrimitive.Empty.displayName;

const CommandGroup = React.forwardRef<
  React.ElementRef<typeof CommandPrimitive.Group>,
  React.ComponentPropsWithoutRef<typeof CommandPrimitive.Group>
>(({ className, ...props }, ref) => (
  <CommandPrimitive.Group
    ref={ref}
    className={cn(
      'overflow-hidden p-1 text-foreground [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-muted-foreground',
      className
    )}
    {...props}
  />
));
CommandGroup.displayName = CommandPrimitive.Group.displayName;

const CommandItem = React.forwardRef<
  React.ElementRef<typeof CommandPrimitive.Item>,
  React.ComponentPropsWithoutRef<typeof CommandPrimitive.Item>
>(({ className, ...props }, ref) => (
  <CommandPrimitive.Item
    ref={ref}
    className={cn(
      'relative flex cursor-default select-none items-center rounded-sm px-2 py-1.5 text-sm outline-none aria-selected:bg-accent aria-selected:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50',
      className
    )}
    {...props}
  />
));
CommandItem.displayName = CommandPrimitive.Item.displayName;

const CommandShortcut = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLSpanElement>) => {
  return (
    <span
      className={cn('ml-auto text-xs tracking-widest text-muted-foreground', className)}
      {...props}
    />
  );
};
CommandShortcut.displayName = 'CommandShortcut';

export {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandShortcut,
};
```

**Step 2: Create command palette component**

```typescript
// apps/web/features/shared/components/CommandPalette.tsx
'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandShortcut,
} from './ui/command-dialog';
import { Search, FileText, BookOpen, RotateCcw, Settings, Home } from 'lucide-react';

export function CommandPalette() {
  const [open, setOpen] = useState(false);
  const router = useRouter();

  useEffect(() => {
    const handleOpen = () => setOpen(true);
    const handleClose = () => setOpen(false);

    window.addEventListener('open-command-palette', handleOpen);
    window.addEventListener('close-all-modals', handleClose);

    return () => {
      window.removeEventListener('open-command-palette', handleOpen);
      window.removeEventListener('close-all-modals', handleClose);
    };
  }, []);

  const handleNavigate = (path: string) => {
    setOpen(false);
    router.push(path);
  };

  return (
    <CommandDialog open={open} onOpenChange={setOpen}>
      <CommandInput placeholder="搜索文档、课程、设置..." />
      <CommandList>
        <CommandEmpty>没有找到结果</CommandEmpty>

        <CommandGroup heading="快捷操作">
          <CommandItem onSelect={() => handleNavigate('/editor/new')}>
            <FileText className="mr-2 h-4 w-4" />
            <span>新建文档</span>
            <CommandShortcut>⌘N</CommandShortcut>
          </CommandItem>
          <CommandItem onSelect={() => handleNavigate('/create')}>
            <BookOpen className="mr-2 h-4 w-4" />
            <span>创建课程</span>
            <CommandShortcut>⌘L</CommandShortcut>
          </CommandItem>
          <CommandItem onSelect={() => handleNavigate('/review')}>
            <RotateCcw className="mr-2 h-4 w-4" />
            <span>开始复习</span>
            <CommandShortcut>⌘R</CommandShortcut>
          </CommandItem>
        </CommandGroup>

        <CommandGroup heading="导航">
          <CommandItem onSelect={() => handleNavigate('/')}>
            <Home className="mr-2 h-4 w-4" />
            <span>首页</span>
            <CommandShortcut>⌘G H</CommandShortcut>
          </CommandItem>
          <CommandItem onSelect={() => handleNavigate('/settings')}>
            <Settings className="mr-2 h-4 w-4" />
            <span>设置</span>
            <CommandShortcut>⌘,</CommandShortcut>
          </CommandItem>
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}
```

**Step 3: Add cmdk dependency**

```bash
cd apps/web && pnpm add cmdk
```

**Step 4: Commit**

```bash
git add apps/web/features/shared/components/CommandPalette.tsx apps/web/features/shared/components/ui/command-dialog.tsx apps/web/package.json
git commit -m "feat(ui): add command palette component"
```

---

## Phase 3: Home Page — Command-First Hub

### Task 6: Redesign Home Page

**Files:**
- Modify: `apps/web/app/page.tsx`
- Modify: `apps/web/features/shared/components/home/HeroInput.tsx`
- Modify: `apps/web/features/shared/components/home/RecentAccess.tsx`

**Step 1: Create new minimalist home page**

```typescript
// apps/web/app/page.tsx
import { Suspense } from 'react';
import { SmartInput } from '@/features/shared/components/home/SmartInput';
import { ContextualCards } from '@/features/shared/components/home/ContextualCards';
import { KeyboardHints } from '@/features/shared/components/home/KeyboardHints';

export default function HomePage() {
  return (
    <div className="min-h-screen flex flex-col">
      {/* Minimal top bar */}
      <header className="flex h-14 items-center justify-between px-6">
        <a href="/" className="text-sm font-medium text-muted-foreground hover:text-foreground">
          NexusNote
        </a>
        <UserAvatar />
      </header>

      {/* Main content */}
      <main className="flex-1 flex flex-col items-center justify-center px-4">
        <Suspense fallback={<SmartInputSkeleton />}>
          <div className="w-full max-w-2xl">
            <SmartInput />
          </div>
        </Suspense>

        <div className="mt-12 w-full max-w-3xl">
          <ContextualCards />
        </div>
      </main>

      {/* Keyboard hints - desktop only */}
      <footer className="py-6 hidden md:block">
        <KeyboardHints />
      </footer>
    </div>
  );
}
```

**Step 2: Create smart input component**

```typescript
// apps/web/features/shared/components/home/SmartInput.tsx
'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Search } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

const suggestions = [
  { type: 'course', icon: '📚', label: '创建课程', query: '学' },
  { type: 'search', icon: '🔍', label: '搜索知识库', query: '' },
  { type: 'note', icon: '📝', label: '新建笔记', query: '' },
];

const placeholders = [
  '学点什么...',
  '搜索文档...',
  '创建闪卡...',
];

export function SmartInput() {
  const [query, setQuery] = useState('');
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [placeholderIndex, setPlaceholderIndex] = useState(0);
  const router = useRouter();

  useEffect(() => {
    const interval = setInterval(() => {
      setPlaceholderIndex((i) => (i + 1) % placeholders.length);
    }, 3000);
    return () => clearInterval(interval);
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;

    // Intent detection
    if (query.includes('学') || query.includes('课程')) {
      router.push(`/create?goal=${encodeURIComponent(query)}`);
    } else if (query.includes('复习') || query.includes('闪卡')) {
      router.push('/review');
    } else if (query.includes('笔记')) {
      router.push('/editor/new');
    } else {
      router.push(`/search?q=${encodeURIComponent(query)}`);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="relative">
      <div className="relative group">
        <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
          <Search className="h-5 w-5 text-muted-foreground group-focus-within:text-foreground transition-colors" />
        </div>
        <input
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setShowSuggestions(e.target.value.length > 0);
          }}
          onFocus={() => setShowSuggestions(query.length > 0)}
          onBlur={() => setTimeout(() => setShowSuggestions(false), 200)}
          placeholder={placeholders[placeholderIndex]}
          className="w-full h-14 pl-12 pr-32 text-lg rounded-xl border-2 border-border bg-background ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:border-transparent transition-all"
        />
        <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1 text-xs text-muted-foreground bg-muted px-2 py-1 rounded">
          ⌘K
        </div>
      </div>

      <AnimatePresence>
        {showSuggestions && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="absolute top-full left-0 right-0 mt-2 bg-popover border rounded-lg shadow-lg overflow-hidden z-50"
          >
            {suggestions.map((suggestion, i) => (
              <button
                key={i}
                type="button"
                onClick={() => {
                  if (suggestion.type === 'course') {
                    router.push('/create');
                  } else if (suggestion.type === 'note') {
                    router.push('/editor/new');
                  }
                }}
                className="w-full px-4 py-3 text-left hover:bg-accent flex items-center gap-3 transition-colors"
              >
                <span>{suggestion.icon}</span>
                <span>{suggestion.label}</span>
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </form>
  );
}

function SmartInputSkeleton() {
  return (
    <div className="w-full h-14 rounded-xl border bg-muted animate-pulse" />
  );
}
```

**Step 3: Create contextual cards component**

```typescript
// apps/web/features/shared/components/home/ContextualCards.tsx
'use client';

import { motion } from 'framer-motion';
import { BookOpen, RotateCcw, FileText } from 'lucide-react';

interface Card {
  id: string;
  type: 'continue-learning' | 'review-due' | 'recent-note';
  title: string;
  subtitle?: string;
  progress?: number;
  action: () => void;
}

export function ContextualCards() {
  // TODO: Fetch real data from API
  const cards: Card[] = [
    {
      id: '1',
      type: 'continue-learning',
      title: 'Rust 基础入门',
      subtitle: '第3章 / 8章',
      progress: 37,
      action: () => {},
    },
    {
      id: '2',
      type: 'review-due',
      title: '12 张闪卡待复习',
      subtitle: '今日到期',
      action: () => {},
    },
    {
      id: '3',
      type: 'recent-note',
      title: '会议笔记',
      subtitle: '2分钟前',
      action: () => {},
    },
  ];

  const getIcon = (type: Card['type']) => {
    switch (type) {
      case 'continue-learning':
        return <BookOpen className="h-5 w-5" />;
      case 'review-due':
        return <RotateCcw className="h-5 w-5" />;
      case 'recent-note':
        return <FileText className="h-5 w-5" />;
    }
  };

  if (cards.length === 0) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="text-center py-12"
      >
        <p className="text-muted-foreground mb-4">开始你的第一门课程</p>
        <button className="text-primary font-medium">
          创建课程 →
        </button>
      </motion.div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      {cards.map((card, i) => (
        <motion.button
          key={card.id}
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: i * 0.1 }}
          onClick={card.action}
          className="text-left p-6 rounded-xl border bg-card hover:border-primary/50 hover:shadow-lg transition-all group"
        >
          <div className="flex items-start gap-3 mb-3">
            <div className="text-muted-foreground group-hover:text-primary transition-colors">
              {getIcon(card.type)}
            </div>
            <div className="flex-1 min-w-0">
              <h3 className="font-medium truncate">{card.title}</h3>
              {card.subtitle && (
                <p className="text-sm text-muted-foreground">{card.subtitle}</p>
              )}
            </div>
          </div>
          {card.progress !== undefined && (
            <div className="w-full bg-muted rounded-full h-1.5">
              <div
                className="bg-primary h-1.5 rounded-full transition-all"
                style={{ width: `${card.progress}%` }}
              />
            </div>
          )}
        </motion.button>
      ))}
    </div>
  );
}
```

**Step 4: Create keyboard hints component**

```typescript
// apps/web/features/shared/components/home/KeyboardHints.tsx
export function KeyboardHints() {
  return (
    <div className="flex justify-center gap-8 text-sm text-muted-foreground">
      <span>⌘N 新文档</span>
      <span>⌘L 学习</span>
      <span>⌘R 复习</span>
    </div>
  );
}
```

**Step 5: Commit**

```bash
git add apps/web/app/page.tsx apps/web/features/shared/components/home/
git commit -m "feat(ui): redesign home page with command-first approach"
```

---

## Phase 4: Editor Page — Minimalist Immersive

### Task 7: Redesign Editor Page

**Files:**
- Modify: `apps/web/app/editor/[id]/page.tsx`
- Modify: `apps/web/features/editor/components/Editor.tsx`

**Step 1: Update editor page layout**

```typescript
// apps/web/app/editor/[id]/page.tsx
import { EditorHeader } from '@/features/editor/components/EditorHeader';
import { Editor } from '@/features/editor/components/Editor';
import { AIFloatingButton } from '@/features/editor/components/AIFloatingButton';
import { AISidebar } from '@/features/editor/components/AISidebar';

export default function EditorPage({ params }: { params: { id: string } }) {
  return (
    <div className="min-h-screen">
      <EditorHeader documentId={params.id} />

      <main className="content-container py-8">
        <Editor documentId={params.id} />
      </main>

      <AIFloatingButton />
      <AISidebar />
    </div>
  );
}
```

**Step 2: Create minimal editor header**

```typescript
// apps/web/features/editor/components/EditorHeader.tsx
'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Cloud, User } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

interface EditorHeaderProps {
  documentId: string;
}

export function EditorHeader({ documentId }: EditorHeaderProps) {
  const [visible, setVisible] = useState(true);
  const [title, setTitle] = useState('');
  const [syncStatus, setSyncStatus] = useState<'synced' | 'syncing' | 'error'>('synced');
  const router = useRouter();

  useEffect(() => {
    const handleScroll = () => {
      const scrollY = window.scrollY;
      setVisible(scrollY < 100 || scrollY < (window.lastScrollY || 0));
      window.lastScrollY = scrollY;
    };

    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // TODO: Fetch document title and sync status

  return (
    <AnimatePresence mode="wait">
      {visible && (
        <motion.header
          initial={{ y: 0, opacity: 1 }}
          exit={{ y: -44, opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed top-0 left-0 right-0 h-11 bg-background/80 backdrop-blur-sm border-b flex items-center justify-between px-4 z-40"
        >
          <button
            onClick={() => router.back()}
            className="p-2 hover:bg-accent rounded-lg transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>

          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="无标题文档"
            className="text-sm font-medium bg-transparent border-none outline-none text-center max-w-[200px]"
          />

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1 text-xs text-muted-foreground">
              <Cloud className="h-3 w-3" />
              <span>{syncStatus === 'synced' ? '已同步' : '同步中...'}</span>
            </div>
            <User className="h-4 w-4 text-muted-foreground" />
          </div>
        </motion.header>
      )}
    </AnimatePresence>
  );
}
```

**Step 3: Create AI floating button**

```typescript
// apps/web/features/editor/components/AIFloatingButton.tsx
'use client';

import { useState } from 'react';
import { MessageSquare } from 'lucide-react';
import { motion } from 'framer-motion';

export function AIFloatingButton() {
  const [hovered, setHovered] = useState(false);

  const handleClick = () => {
    window.dispatchEvent(new CustomEvent('toggle-ai-sidebar'));
  };

  return (
    <motion.button
      onClick={handleClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      whileHover={{ scale: 1.05 }}
      whileTap={{ scale: 0.95 }}
      className="fixed bottom-8 right-8 w-12 h-12 rounded-full bg-primary text-primary-foreground shadow-lg flex items-center justify-center hover:shadow-xl transition-all z-30"
      style={{ opacity: hovered ? 1 : 0.7 }}
    >
      <MessageSquare className="h-5 w-5" />
      <span className="sr-only">打开 AI 助手</span>
    </motion.button>
  );
}
```

**Step 4: Update Editor with centered max-width**

```typescript
// apps/web/features/editor/components/Editor.tsx
// Modify the editor container to use content-container class
// and set max-width to 720px centered

export function Editor({ documentId }: { documentId: string }) {
  return (
    <div className="content-container mx-auto">
      {/* Existing editor content */}
      <TiptapEditor content={content} />
    </div>
  );
}
```

**Step 5: Commit**

```bash
git add apps/web/app/editor apps/web/features/editor/components/
git commit -m "feat(ui): redesign editor with minimalist immersive layout"
```

---

## Phase 5: Learning Page — Reading-Focused

### Task 8: Redesign Learning Page

**Files:**
- Modify: `apps/web/app/learn/[courseId]/page.tsx`
- Create: `apps/web/features/learning/components/LearningHeader.tsx`
- Create: `apps/web/features/learning/components/LearningProgressBar.tsx`

**Step 1: Update learning page layout**

```typescript
// apps/web/app/learn/[courseId]/page.tsx
import { LearningHeader } from '@/features/learning/components/LearningHeader';
import { ChapterContent } from '@/features/learning/components/ChapterContent';
import { LearningProgressBar } from '@/features/learning/components/LearningProgressBar';

export default function LearningPage({ params }: { params: { courseId: string } }) {
  return (
    <div className="min-h-screen pb-16">
      <LearningHeader courseId={params.courseId} />

      <main className="content-container py-8">
        <ChapterContent courseId={params.courseId} />
      </main>

      <LearningProgressBar courseId={params.courseId} />
    </div>
  );
}
```

**Step 2: Create learning header**

```typescript
// apps/web/features/learning/components/LearningHeader.tsx
'use client';

import { ArrowLeft, User } from 'lucide-react';
import { useRouter } from 'next/navigation';

interface LearningHeaderProps {
  courseId: string;
}

export function LearningHeader({ courseId }: LearningHeaderProps) {
  const router = useRouter();

  // TODO: Fetch course info

  return (
    <header className="h-11 flex items-center justify-between px-4 border-b">
      <button
        onClick={() => router.back()}
        className="p-2 hover:bg-accent rounded-lg transition-colors"
      >
        <ArrowLeft className="h-4 w-4" />
      </button>

      <div className="text-sm font-medium">
        Rust 基础入门 · 第3章/8章
      </div>

      <User className="h-4 w-4 text-muted-foreground" />
    </header>
  );
}
```

**Step 3: Create learning progress bar**

```typescript
// apps/web/features/learning/components/LearningProgressBar.tsx
'use client';

import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { motion } from 'framer-motion';

interface LearningProgressBarProps {
  courseId: string;
}

export function LearningProgressBar({ courseId }: LearningProgressBarProps) {
  const [currentChapter, setCurrentChapter] = useState(3);
  const totalChapters = 8;

  return (
    <div className="fixed bottom-0 left-0 right-0 h-14 bg-background border-t flex items-center px-4 z-40">
      <button className="p-2 hover:bg-accent rounded-lg transition-colors">
        <ChevronLeft className="h-4 w-4" />
      </button>

      <div className="flex-1 mx-4">
        <div className="relative h-1 bg-muted rounded-full overflow-hidden group">
          <motion.div
            className="absolute left-0 top-0 h-full bg-primary"
            initial={{ width: 0 }}
            animate={{ width: `${(currentChapter / totalChapters) * 100}%` }}
            transition={{ duration: 0.5 }}
          />
          <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity">
            {/* Chapter selector tooltip */}
          </div>
        </div>
        <p className="text-xs text-muted-foreground mt-1 text-center">
          第 {currentChapter} 章 / 共 {totalChapters} 章
        </p>
      </div>

      <button className="p-2 hover:bg-accent rounded-lg transition-colors">
        <ChevronRight className="h-4 w-4" />
      </button>
    </div>
  );
}
```

**Step 4: Commit**

```bash
git add apps/web/app/learn apps/web/features/learning/components/
git commit -m "feat(ui): redesign learning page with reading-focused layout"
```

---

## Phase 6: Course Create Page — Conversational

### Task 9: Redesign Course Create Page

**Files:**
- Modify: `apps/web/app/create/page.tsx`

**Step 1: Update create page with centered layout**

```typescript
// apps/web/app/create/page.tsx
import { CourseChat } from '@/features/learning/components/create/CourseChat';
import { CourseGeneration } from '@/features/learning/components/create/CourseGeneration';

export default function CreatePage() {
  return (
    <div className="min-h-screen flex flex-col">
      <header className="h-14 flex items-center justify-between px-6 border-b">
        <button className="text-sm text-muted-foreground hover:text-foreground">
          ← 返回
        </button>
        <UserAvatar />
      </header>

      <main className="content-container py-8">
        <CourseChat />
      </main>
    </div>
  );
}
```

**Step 5: Commit**

```bash
git add apps/web/app/create apps/web/features/learning/components/create/
git commit -m "feat(ui): redesign course create page with conversational UI"
```

---

## Phase 7: Polish — Animations and Mobile

### Task 10: Add Page Transitions

**Files:**
- Create: `apps/web/features/shared/components/PageTransition.tsx`
- Modify: `apps/web/app/layout.tsx`

**Step 1: Create page transition component**

```typescript
// apps/web/features/shared/components/PageTransition.tsx
'use client';

import { motion } from 'framer-motion';

export function PageTransition({ children }: { children: React.ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, x: -20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 20 }}
      transition={{ duration: 0.2, ease: 'easeOut' }}
    >
      {children}
    </motion.div>
  );
}
```

**Step 2: Add template wrapper for transitions**

```typescript
// apps/web/app/layout.tsx
// Add this at the root level:
import { PageTransition } from '@/features/shared/components/PageTransition';

// Wrap {children} with PageTransition:
<PageTransition>{children}</PageTransition>
```

**Step 3: Commit**

```bash
git add apps/web/features/shared/components/PageTransition.tsx apps/web/app/layout.tsx
git commit -m "feat(ui): add page transition animations"
```

---

### Task 11: Mobile Responsive Adjustments

**Files:**
- Modify: All page components for mobile

**Step 1: Add mobile-specific adjustments**

For each page component, ensure:
- Content container uses responsive padding
- Touch targets are at least 44px (use `.touch-comfortable` class)
- Floating elements are positioned appropriately on small screens

**Step 2: Commit**

```bash
git add apps/web/app/
git commit -m "feat(ui): add mobile responsive adjustments"
```

---

## Testing Checklist

After completing all tasks, verify:

1. **Navigation**: Cmd+K opens command palette, all shortcuts work
2. **Home Page**: Smart input redirects correctly, contextual cards display
3. **Editor**: 720px centered, AI sidebar toggles with Cmd+J
4. **Learning**: Reading flow is immersive, progress bar functional
5. **Create**: Chat interface feels conversational
6. **Mobile**: All pages work on mobile, touch targets adequate
7. **Dark Mode**: Color palette works in both themes
8. **Animations**: Transitions feel smooth (200-300ms)

---

**Total Estimated Tasks**: 11
**Total Estimated Time**: 8-12 hours for a developer familiar with the stack
