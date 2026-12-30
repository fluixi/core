import { createSSRApp, defineComponent, h, inject, nextTick, provide, ref } from 'vue';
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

  it('sends the markup among the Vue siblings and hydrates it in place', async () => {
    const FxCounter = toVue(Counter, { hydrate: 'load' });
    const label = ref('a');
    let presses = 0;
    const App = defineComponent({
      setup: () => () => h('section', [h('p', 'vue'), h(FxCounter, { label: label.value, onPress: () => presses++ })]),
    });
    const html = await serverRender(App);
    expect(html).toMatch(/<p>vue<\/p><!--\[--><template data-fx data-fx-ssr><\/template><button[^>]*>a:0<\/button><!--fx\]--><!----><!--\]-->/);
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
    expect(el.querySelector('fluixi-boundary')).toBeNull();
    expect(el.querySelector('template')!.hasAttribute('data-fx-ssr')).toBe(false);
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

  it('runs a hydrated component handler before the Vue parent', async () => {
    const FxCounter = toVue(Counter, { container: 'boundary' });
    const calls: string[] = [];
    const App = defineComponent({
      setup: () => () => h('div', { onClick: () => calls.push('vue') }, [h(FxCounter, { label: 'a', onPress: () => calls.push('fluixi') })]),
    });
    const el = container();
    el.innerHTML = await serverRender(App);
    const app = createSSRApp(App);
    app.mount(el);
    await settle();
    const removed = vi.spyOn(el.querySelector('fluixi-boundary')!, 'removeEventListener');
    el.querySelector('button')!.click();
    expect(calls).toEqual(['fluixi', 'vue']);
    app.unmount();
    expect(removed.mock.calls.map(([name]) => name)).toContain('click');
  });

  it('hydrates with the page by default', async () => {
    const FxCounter = toVue(Counter);
    const App = defineComponent({ setup: () => () => h('div', [h(FxCounter, { label: 'a' })]) });
    const el = container();
    el.innerHTML = await serverRender(App);
    fluixi.mounts = 0;
    const app = createSSRApp(App);
    app.mount(el);
    await nextTick();
    expect(fluixi.mounts).toBe(1);
    app.unmount();
  });

  it('hydrates when idle with hydrate: idle, and not at all once unmounted first', async () => {
    const FxCounter = toVue(Counter, { hydrate: 'idle' });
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

  it('sends a default slot inside the markup and renders it there once hydrated', async () => {
    const FxBox = toVue(Box, { hydrate: 'load' });
    const count = ref(0);
    const App = defineComponent({
      setup: () => () => h('section', [h(FxBox, null, { default: () => h('b', { onClick: () => count.value++ }, `child ${count.value}`) })]),
    });
    const html = await serverRender(App);
    expect(html).toMatch(/<template data-fx data-fx-ssr><\/template><div[^>]*><fluixi-boundary[^>]* data-fx-slot[^>]*><b>child 0<\/b><\/fluixi-boundary><\/div><!--fx\]-->/);
    const el = container();
    el.innerHTML = html;
    const div = el.querySelector('div')!;
    fluixi.mounts = 0;
    const warnings = captureWarnings();
    const app = createSSRApp(App);
    app.mount(el);
    await settle();
    warnings.restore();
    expect(warnings.messages).toEqual([]);
    expect(fluixi.mounts).toBe(1);
    expect(el.querySelector('div')).toBe(div);
    expect(el.querySelectorAll('b')).toHaveLength(1);
    expect(el.querySelector('div > fluixi-boundary[data-fx-slot] > b')!.textContent).toBe('child 0');
    el.querySelector('b')!.click();
    await nextTick();
    expect(el.querySelector('b')!.textContent).toBe('child 1');
    app.unmount();
    expect(el.querySelector('b')).toBeNull();
  });

  it('keeps the server slot content until the component hydrates', async () => {
    const FxBox = toVue(Box, { hydrate: 'visible' });
    const App = defineComponent({ setup: () => () => h('div', { style: 'margin-top:200vh' }, [h(FxBox, null, { default: () => h('b', 'child') })]) });
    const el = container();
    el.innerHTML = await serverRender(App);
    fluixi.mounts = 0;
    const app = createSSRApp(App);
    app.mount(el);
    await settle();
    expect(fluixi.mounts).toBe(0);
    expect(el.querySelectorAll('b')).toHaveLength(1);
    expect(el.querySelector('b')!.textContent).toBe('child');
    app.unmount();
  });

  it('renders the slot with Vue context, and Fluixi inside it, on the server', async () => {
    const FxBox = toVue(Box, { hydrate: 'load' });
    const FxCounter = toVue(Counter, { hydrate: 'load' });
    const Named = defineComponent({ setup: () => () => h('i', String(inject('name'))) });
    const App = defineComponent({
      setup() {
        provide('name', 'from vue');
        return () => h('section', [h(FxBox, null, { default: () => [h(Named), h(FxCounter, { label: 'in' })] })]);
      },
    });
    const html = await serverRender(App);
    expect(html).toContain('<i>from vue</i>');
    expect(html).toMatch(/<fluixi-boundary[^>]* data-fx-slot[^>]*>.*<button[^>]*>in:0<\/button>.*<\/fluixi-boundary><\/div>/);
    const el = container();
    el.innerHTML = html;
    fluixi.mounts = 0;
    const warnings = captureWarnings();
    const app = createSSRApp(App);
    app.mount(el);
    await settle();
    warnings.restore();
    expect(warnings.messages).toEqual([]);
    expect(fluixi.mounts).toBe(2);
    expect(el.querySelectorAll('button')).toHaveLength(1);
    el.querySelector('button')!.click();
    expect(el.querySelector('button')!.textContent).toBe('in:1');
    app.unmount();
  });

  it('gives each component its own slot when one with a slot sits in the slot of another', async () => {
    const FxBox = toVue(Box, { hydrate: 'load' });
    const App = defineComponent({
      setup: () => () => h('section', [h(FxBox, null, { default: () => [h('b', 'outer'), h(FxBox, null, { default: () => h('i', 'inner') })] })]),
    });
    const html = await serverRender(App);
    expect(html).toContain('<i>inner</i>');
    const el = container();
    el.innerHTML = html;
    const outer = el.querySelector('div')!;
    fluixi.mounts = 0;
    const warnings = captureWarnings();
    const app = createSSRApp(App);
    app.mount(el);
    await settle();
    warnings.restore();
    expect(warnings.messages).toEqual([]);
    expect(fluixi.mounts).toBe(2);
    // The outer markup is adopted; the slot's content, the inner component with it, renders anew.
    expect(el.querySelector('div')).toBe(outer);
    expect(el.querySelectorAll('div')).toHaveLength(2);
    expect(el.querySelectorAll('b')).toHaveLength(1);
    expect(el.querySelectorAll('i')).toHaveLength(1);
    expect(el.querySelector('div > fluixi-boundary[data-fx-slot] > div > fluixi-boundary[data-fx-slot] > i')!.textContent).toBe('inner');
    app.unmount();
  });

  it("sends a default slot inside a boundary's markup with container: 'boundary'", async () => {
    const FxBox = toVue(Box, { hydrate: 'load', container: 'boundary' });
    const App = defineComponent({ setup: () => () => h('section', [h(FxBox, null, { default: () => h('b', 'child') })]) });
    const html = await serverRender(App);
    expect(html).toMatch(/<fluixi-boundary [^>]*data-fx-ssr[^>]*><div[^>]*><fluixi-boundary[^>]* data-fx-slot[^>]*><b>child<\/b>/);
    const el = container();
    el.innerHTML = html;
    const warnings = captureWarnings();
    const app = createSSRApp(App);
    app.mount(el);
    await settle();
    warnings.restore();
    expect(warnings.messages).toEqual([]);
    expect(el.querySelectorAll('b')).toHaveLength(1);
    expect(el.querySelector('div > fluixi-boundary[data-fx-slot] > b')!.textContent).toBe('child');
    app.unmount();
  });

  it('hydrates two ranges in one parent apart, each against its own markup', async () => {
    const FxCounter = toVue(Counter, { hydrate: 'load' });
    const App = defineComponent({
      setup: () => () => h('div', [h(FxCounter, { label: 'a' }), h('i', 'vue'), h(FxCounter, { label: 'b' })]),
    });
    const el = container();
    el.innerHTML = await serverRender(App);
    const buttons = [...el.querySelectorAll('button')];
    const warnings = captureWarnings();
    const app = createSSRApp(App);
    app.mount(el);
    await settle();
    warnings.restore();
    expect(warnings.messages).toEqual([]);
    expect([...el.querySelectorAll('button')]).toEqual(buttons);
    buttons[1].click();
    expect(buttons.map((b) => b.textContent)).toEqual(['a:0', 'b:1']);
    expect(el.querySelector('div')!.textContent).toBe('a:0vueb:1');
    app.unmount();
    expect(el.querySelector('button')).toBeNull();
  });

  it('keeps the markup in place when a dev re-render follows hydration', async () => {
    const FxCounter = toVue(Counter, { hydrate: 'load' });
    const label = ref('a');
    const App = defineComponent({ setup: () => () => h('div', [h(FxCounter, { label: label.value })]) });
    const el = container();
    el.innerHTML = await serverRender(App);
    const button = el.querySelector('button')!;
    const app = createSSRApp(App);
    app.mount(el);
    await settle();
    label.value = 'b';
    await nextTick();
    label.value = 'c';
    await nextTick();
    expect(el.querySelector('button')).toBe(button);
    expect(button.textContent).toBe('c:0');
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
