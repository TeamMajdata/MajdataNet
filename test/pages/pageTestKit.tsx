import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { LazyMotion } from 'framer-motion';
import { MemoryRouter, Routes } from 'react-router-dom';
import { SWRConfig } from 'swr';
import { loadMotionFeatures } from '@/utils/loadMotionFeatures';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | undefined;
let container: HTMLDivElement | undefined;

/** 等一轮异步：请求返回、SWR 写入缓存、页面重新渲染。 */
export async function settle() {
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
}

/**
 * 把页面挂到内存路由上并等首批请求返回。
 * @param entry 初始地址，例如 `/admin/users?username=bob`。
 * @param routes `<Route>` 元素，和 App 里的写法一样。
 * @returns 页面所在的容器；弹窗通过 portal 挂在 document.body 下，不在容器里。
 */
export async function mountPage(entry: string, routes: ReactNode): Promise<HTMLDivElement> {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  await act(async () => root!.render(
    <LazyMotion features={loadMotionFeatures} strict>
      {/* 每次挂载用新的缓存，用例之间互不影响 */}
      <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
        <MemoryRouter initialEntries={[entry]}><Routes>{routes}</Routes></MemoryRouter>
      </SWRConfig>
    </LazyMotion>,
  ));
  await settle();
  return container;
}

/** 卸载 mountPage 挂上的页面；在 afterEach 里调用。 */
export function unmountPage() {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = undefined;
  container = undefined;
}

/** 文字完全相同的按钮；找不到时抛错，免得用例在后面的 click 上才失败。 */
export function button(text: string, scope: ParentNode = document.body): HTMLButtonElement {
  const found = [...scope.querySelectorAll('button')].find((item) => item.textContent?.trim() === text);
  if (!found) throw new Error(`no button "${text}"`);
  return found;
}

/** 点击并等这次点击引发的请求和渲染结束。 */
export async function click(element: HTMLElement) {
  await act(async () => element.click());
  await settle();
}

export const dialog = () => document.body.querySelector<HTMLElement>('[role="dialog"]');
export const confirmation = () => document.body.querySelector<HTMLElement>('[role="alertdialog"]');

/** 给 scope 里 name 对应的输入框、文本框或下拉框填值，并触发 React 的 onChange。 */
export function fill(scope: ParentNode, name: string, value: string) {
  const element = scope.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(`[name="${name}"]`);
  if (!element) throw new Error(`no field "${name}"`);
  const prototype = element instanceof HTMLSelectElement ? HTMLSelectElement.prototype
    : element instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  act(() => {
    Object.getOwnPropertyDescriptor(prototype, 'value')!.set!.call(element, value);
    element.dispatchEvent(new Event(element instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
  });
}

/** 提交 scope 里的表单（相当于按回车）。 */
export async function submit(scope: ParentNode) {
  const form = scope.querySelector('form');
  if (!form) throw new Error('no form');
  await act(async () => { form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
  await settle();
}

/** 一次请求的方法、地址和 JSON 请求体，方便断言。 */
export interface RecordedRequest {
  method: string;
  url: string;
  body: unknown;
}

/** fetch 的调用记录里除 GET 以外的请求，按发出的顺序。 */
export function writes(fetchMock: { mock: { calls: [input: RequestInfo | URL, init?: RequestInit][] } }): RecordedRequest[] {
  return fetchMock.mock.calls
    .filter(([, init]) => (init?.method ?? 'GET') !== 'GET')
    .map(([input, init]) => ({
      method: init!.method!,
      url: String(input),
      body: typeof init?.body === 'string' ? JSON.parse(init.body) as unknown : undefined,
    }));
}

/** 后端的错误响应：`{ code, message }` 加 HTTP 状态码。 */
export function apiError(status: number, code: number, message: string): Response {
  return Response.json({ code, message }, { status });
}
