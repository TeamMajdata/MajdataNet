import { useEffect, useRef } from 'react';

/**
 * 用户最近一次操作是不是触摸（手指 / 触控笔）。
 *
 * 用来决定能不能程序化 `focus()` 文本框：触摸时聚焦会让系统键盘弹出来，鼠标和实体键盘不会。
 * 看的是实际输入方式而不是设备或窗口宽度，所以 iPad 接了鼠标 / 键盘就按桌面处理。
 * 返回 ref 而不是 state：只在事件回调里读，切换输入方式不需要重新渲染。
 */
export function useTouchInputRef() {
  const touchRef = useRef(false);
  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      touchRef.current = event.pointerType === 'touch' || event.pointerType === 'pen';
    };
    const onKeyDown = () => { touchRef.current = false; };
    // 捕获阶段：页面里的 stopPropagation 拦不住，也保证先于各控件自己的处理函数更新
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, []);
  return touchRef;
}
