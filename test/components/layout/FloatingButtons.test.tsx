import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { LazyMotion } from 'framer-motion';
import { afterEach, describe, expect, it } from 'vitest';
import FloatingButtons from '@/components/layout/FloatingButtons';
import { loadMotionFeatures } from '@/utils/loadMotionFeatures';
import '@/i18n';

const testGlobals = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean };
testGlobals.IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | undefined;
let container: HTMLDivElement | undefined;

function mount(path: string) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root!.render(
      <MemoryRouter initialEntries={[path]}>
        <LazyMotion features={loadMotionFeatures} strict>
          <FloatingButtons />
        </LazyMotion>
      </MemoryRouter>,
    );
  });
}

afterEach(async () => {
  await act(async () => root?.unmount());
  container?.remove();
  document.body.innerHTML = '';
  root = undefined;
  container = undefined;
});

describe('floating buttons', () => {
  it('shows the download entry and back-to-top on normal pages', () => {
    mount('/song?id=song-1');
    expect(document.querySelectorAll('button')).toHaveLength(2);
    expect(document.querySelector('[data-download-manager-anchor]')).not.toBeNull();
  });

  it('renders nothing on the editor route', () => {
    mount('/editor');
    expect(document.querySelectorAll('button')).toHaveLength(0);
    expect(document.querySelector('[data-download-manager-anchor]')).toBeNull();
  });
});
