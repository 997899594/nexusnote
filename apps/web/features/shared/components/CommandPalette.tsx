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
