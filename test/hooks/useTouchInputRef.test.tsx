import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useTouchInputRef } from '@/hooks/useTouchInputRef';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let container: HTMLDivElement;
let touchRef: { current: boolean };

function Probe() {
  const ref = useTouchInputRef();
  return <button type="button" onPointerDown={(event) => event.stopPropagation()} ref={() => { touchRef = ref; }} />;
}

/** jsdom 不一定带 PointerEvent，用普通事件补上 pointerType */
function press(pointerType: string) {
  const event = new Event('pointerdown', { bubbles: true });
  Object.defineProperty(event, 'pointerType', { value: pointerType });
  container.querySelector('button')!.dispatchEvent(event);
}

beforeEach(() => {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  act(() => root.render(<Probe />));
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe('useTouchInputRef', () => {
  it('starts as non-touch', () => {
    expect(touchRef.current).toBe(false);
  });

  it.each([['touch', true], ['pen', true], ['mouse', false]])('reports %s as %s', (pointerType, expected) => {
    press(pointerType);
    expect(touchRef.current).toBe(expected);
  });

  it('follows the latest input when a mouse or keyboard takes over', () => {
    press('touch');
    press('mouse');
    expect(touchRef.current).toBe(false);
    press('touch');
    container.querySelector('button')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(touchRef.current).toBe(false);
  });

  it('stops listening after unmount', () => {
    act(() => root.render(null));
    window.dispatchEvent(Object.assign(new Event('pointerdown'), { pointerType: 'touch' }));
    expect(touchRef.current).toBe(false);
  });
});
