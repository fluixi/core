import { createApp, defineComponent, h, nextTick, ref } from 'vue';
import { signal } from '@fluixi/reactive';
import { container, counts, Item, resetCounts, settle, shape } from '../test/fixtures.js';
import { toVue } from './to-vue.js';
import { useSignal } from './use-signal.js';

const FxItem = toVue(Item);

function app(render: () => unknown) {
  const el = container();
  const instance = createApp(defineComponent({ render: render as never }));
  instance.mount(el);
  return { el, unmount: () => instance.unmount() };
}

describe('toVue', () => {
  beforeEach(resetCounts);

  it('places the nodes among their Vue siblings, with no element around them', () => {
    const { el, unmount } = app(() => h('ul', [h('li', 'a'), h(FxItem, { label: 'b' }), h('li', 'c')]));
    const ul = el.firstElementChild!;
    expect(ul.querySelector(':scope > span.fx')!.textContent).toBe('b');
    expect(ul.querySelector('template, fluixi-boundary')).toBeNull();
    // Vue's fragment adds its two empty text anchors, and a comment for the absent slot.
    expect(shape(ul)).toBe('li "" <!fx[> <!fx-mount> span button i <!/fx-mount> <!fx]> <!> "" li');
    unmount();
  });

  it('updates the props in place, without mounting again', async () => {
    const label = ref('a');
    const { el, unmount } = app(() => h(FxItem, { label: label.value }));
    const span = el.querySelector('span.fx')!;
    label.value = 'b';
    await nextTick();
    expect(span.textContent).toBe('b');
    expect(el.querySelector('span.fx')).toBe(span);
    expect(counts.mounts).toBe(1);
    unmount();
  });

  it('calls the latest Vue listener through a stable handler', async () => {
    const n = ref(0);
    const { el, unmount } = app(() => {
      const current = n.value;
      return h(FxItem, { label: String(current), onPress: () => (n.value = current + 1) });
    });
    for (let i = 0; i < 3; i++) {
      el.querySelector<HTMLButtonElement>('.fx-press')!.click();
      await nextTick();
    }
    expect(n.value).toBe(3);
    unmount();
  });

  it('moves each range whole through a keyed reorder, and disposes removed ones', async () => {
    const keys = ref(['a', 'b', 'c']);
    const { el, unmount } = app(() => h('ol', keys.value.map((k) => h(FxItem, { key: k, label: k }))));
    keys.value = ['c', 'a', 'b'];
    await nextTick();
    expect([...el.querySelectorAll('span.fx')].map((s) => s.textContent).join()).toBe('c,a,b');
    expect(counts.mounts).toBe(3);
    keys.value = ['b'];
    await nextTick();
    expect([...el.querySelectorAll('span.fx')].map((s) => s.textContent).join()).toBe('b');
    expect(el.querySelectorAll('button')).toHaveLength(1);
    expect(counts.cleanups).toBe(2);
    unmount();
  });

  it('disposes the tree and leaves no nodes when Vue unmounts it', () => {
    const { el, unmount } = app(() => h('p', [h(FxItem, { label: 'a' })]));
    unmount();
    expect(counts.cleanups).toBe(1);
    expect(el.innerHTML).toBe('');
  });

  it('wraps the nodes in <fluixi-boundary> with container: boundary', () => {
    const Boxed = toVue(Item, { container: 'boundary' });
    const { el, unmount } = app(() => h(Boxed, { label: 'a' }));
    const host = el.querySelector('fluixi-boundary')!;
    expect(getComputedStyle(host).display).toBe('contents');
    expect(host.querySelector('span.fx')!.textContent).toBe('a');
    unmount();
  });

  it('hands the default slot to the component as a node it places', async () => {
    const text = ref('one');
    const { el, unmount } = app(() => h(FxItem, { label: 'a' }, { default: () => h('b', text.value) }));
    expect(el.querySelector('i > fluixi-boundary[data-fx-slot] > b')!.textContent).toBe('one');
    text.value = 'two';
    await nextTick();
    expect(el.querySelector('i b')!.textContent).toBe('two');
    unmount();
  });

  it('runs a Fluixi handler before the Vue parent, and its stopPropagation holds', () => {
    const calls: string[] = [];
    let stop = false;
    const { el, unmount } = app(() =>
      h('div', { onClick: () => calls.push('vue') }, [
        h(FxItem, {
          onPress: (e: Event) => {
            calls.push('fluixi');
            if (stop) e.stopPropagation();
          },
        }),
      ]),
    );
    const button = el.querySelector<HTMLButtonElement>('.fx-press')!;
    button.click();
    expect(calls).toEqual(['fluixi', 'vue']);
    stop = true;
    calls.length = 0;
    button.click();
    expect(calls).toEqual(['fluixi']);
    unmount();
  });

  it('reads a Fluixi signal with useSignal and renders again when it changes', async () => {
    const count = signal(1);
    const Show = defineComponent({
      setup() {
        const value = useSignal(count);
        return () => h('output', value.value);
      },
    });
    const { el, unmount } = app(() => h(Show));
    count.set(2);
    await nextTick();
    expect(el.textContent).toBe('2');
    unmount();
  });

  it('leaves nothing behind after 1000 mounts and unmounts', async () => {
    const on = ref(true);
    const { el, unmount } = app(() => h('section', [on.value ? h(FxItem, { label: 'x' }) : null]));
    for (let i = 0; i < 999; i++) {
      on.value = !on.value;
      await nextTick();
    }
    expect(counts.mounts).toBe(500);
    expect(counts.cleanups).toBe(500);
    expect(el.querySelector('section')!.querySelectorAll('span, button')).toHaveLength(0);
    unmount();
    await settle();
  });
});
