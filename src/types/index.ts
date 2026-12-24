/**
 * 类型定义文件 - 统一导出所有类型
 */

// 导出所有类型模块
export * from './enums';
export * from './user';
export * from './event';
export * from './song';
export * from './score';
export * from './interact';
export * from './timeline';
export * from './components';
export * from './pages';
export * from './download';
export * from './hooks';
export * from './collection';
export * from './admin';
export * from './message';
export * from './radar';

export interface ServerInfo {
  id: string;
  name: string;
}

export interface ApiStatus {
  code: number;
  message: string;
}
