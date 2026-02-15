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
