import { createSSRApp, defineComponent, h, nextTick, ref } from 'vue';
import { renderToString } from 'vue/server-renderer';
import { addDelegatedEventListener, createNativeElement, insert, setServerMode } from '@fluixi/dom';
import { installServerRenderer } from '@fluixi/dom/server';
import { signal } from '@fluixi/reactive';
import { captureWarnings, container, settle } from '../test/fixtures.js';
import { toVue } from './to-vue.js';

installServerRenderer();

const fluixi = { mounts: 0 };

/** A Fluixi counter, built as the compiler builds it on either side. */
function Counter(props: { label?: string; onPress?: (n: number) => void }) {
  fluixi.mounts++;
  const n = signal(0);
  const button = createNativeElement('button') as HTMLButtonElement;
  addDelegatedEventListener(button, 'click', () => {
    n.set(n() + 1);
    props.onPress?.(n());
  });
  insert(button, () => `${props.label}:${n()}`);
  return button;
}

/** A Fluixi box placing what it is given. */
function Box(props: { children?: unknown }) {
  fluixi.mounts++;
  const div = createNativeElement('div');
  insert(div, () => props.children);
  return div;
}

/** Vue's server render, in server mode as a Node process is. */
async function serverRender(root: object): Promise<string> {
  setServerMode(true);
  try {
    return await renderToString(createSSRApp(root));
  } finally {
    setServerMode(false);
  }
}

describe('toVue in a Vue server render', () => {
  beforeEach(() => {
    fluixi.mounts = 0;
  });

  it('sends the markup in a boundary and hydrates it in place', async () => {
    const FxCounter = toVue(Counter, { hydrate: 'load' });
    const label = ref('a');
    let presses = 0;
    const App = defineComponent({
      setup: () => () => h('section', [h('p', 'vue'), h(FxCounter, { label: label.value, onPress: () => presses++ })]),
    });
    const html = await serverRender(App);
    expect(html).toMatch(/<fluixi-boundary style="display:contents;?" data-fx-ssr(="")?>.*a:0.*<\/fluixi-boundary>/);
    const el = container();
    el.innerHTML = html;
    const button = el.querySelector('button')!;
    fluixi.mounts = 0;
    const warnings = captureWarnings();
    const app = createSSRApp(App);
    app.mount(el);
    await settle();
    warnings.restore();
    expect(warnings.messages).toEqual([]);
    expect(fluixi.mounts).toBe(1);
    expect(el.querySelector('button')).toBe(button);
    expect(el.querySelector('fluixi-boundary')!.hasAttribute('data-fx-ssr')).toBe(false);
    button.click();
    expect(button.textContent).toBe('a:1');
    expect(presses).toBe(1);
    label.value = 'b';
    await nextTick();
    expect(el.querySelector('button')).toBe(button);
    expect(button.textContent).toBe('b:1');
    app.unmount();
    expect(el.querySelector('button')).toBeNull();
  });

  it('hydrates when idle by default, and not at all once unmounted first', async () => {
    const FxCounter = toVue(Counter);
    const App = defineComponent({ setup: () => () => h('div', [h(FxCounter, { label: 'a' })]) });
    const el = container();
    el.innerHTML = await serverRender(App);
    fluixi.mounts = 0;
    let app = createSSRApp(App);
    app.mount(el);
    expect(fluixi.mounts).toBe(0);
    await new Promise((resolve) => requestIdleCallback(() => setTimeout(resolve, 20)));
    expect(fluixi.mounts).toBe(1);
    app.unmount();

    const other = container();
    other.innerHTML = await serverRender(App);
    fluixi.mounts = 0;
    app = createSSRApp(App);
    app.mount(other);
    app.unmount();
    await new Promise((resolve) => requestIdleCallback(() => setTimeout(resolve, 20)));
    expect(fluixi.mounts).toBe(0);
  });

  it('renders a component with a default slot on the client', async () => {
    const FxBox = toVue(Box, { hydrate: 'load' });
    const App = defineComponent({ setup: () => () => h(FxBox, null, { default: () => h('b', 'child') }) });
    const html = await serverRender(App);
    expect(html).not.toContain('data-fx-ssr');
    expect(html).not.toContain('child');
    const el = container();
    el.innerHTML = html;
    fluixi.mounts = 0;
    const warnings = captureWarnings();
    const app = createSSRApp(App);
    app.mount(el);
    await settle();
    warnings.restore();
    expect(warnings.messages).toEqual([]);
    expect(fluixi.mounts).toBe(1);
    expect(el.querySelector('fluixi-boundary > div > fluixi-boundary > b')!.textContent).toBe('child');
    app.unmount();
  });

  it('keeps a component rendered on the client after hydration in place', async () => {
    const FxCounter = toVue(Counter);
    const on = ref(false);
    const App = defineComponent({ setup: () => () => h('ul', [on.value ? h(FxCounter, { label: 'late' }) : null]) });
    const el = container();
    el.innerHTML = await serverRender(App);
    const app = createSSRApp(App);
    app.mount(el);
    on.value = true;
    await nextTick();
    expect(el.querySelector('fluixi-boundary')).toBeNull();
    expect(el.querySelector('ul > button')!.textContent).toBe('late:0');
    app.unmount();
  });
});
