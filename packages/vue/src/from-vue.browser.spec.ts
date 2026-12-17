import { defineComponent, h, onMounted, onUnmounted } from 'vue';
import { ErrorBoundary, insert } from '@fluixi/dom';
import { signal } from '@fluixi/reactive';
import { fx, renderFx, settle } from '../test/fixtures.js';
import { fromVue } from './from-vue.js';

const vue = { mounts: 0, unmounts: 0 };

const Card = defineComponent({
  props: { title: String, onPick: Function },
  setup(props, { slots }) {
    onMounted(() => vue.mounts++);
    onUnmounted(() => vue.unmounts++);
    return () => h('article', [h('h2', props.title), h('button', { onClick: () => props.onPick?.('picked') }), slots.default?.()]);
  },
});

const FxCard = fromVue(Card);

describe('fromVue', () => {
  beforeEach(() => {
    vue.mounts = vue.unmounts = 0;
  });

  it('mounts in a <fluixi-boundary> that lays out as its children', async () => {
    const { el, dispose } = renderFx(() => fx(FxCard, { title: 'a' }));
    await settle();
    const host = el.firstElementChild!;
    expect(host.localName).toBe('fluixi-boundary');
    expect(getComputedStyle(host).display).toBe('contents');
    expect(host.querySelector('h2')!.textContent).toBe('a');
    dispose();
  });

  it('updates the same app when a prop changes', async () => {
    const title = signal('a');
    const { el, dispose } = renderFx(() => fx(FxCard, { get title() { return title(); } }));
    await settle();
    const article = el.querySelector('article');
    title.set('b');
    await settle();
    expect(el.querySelector('h2')!.textContent).toBe('b');
    expect(el.querySelector('article')).toBe(article);
    expect(vue.mounts).toBe(1);
    dispose();
  });

  it('lets Vue call back into Fluixi to write a signal', async () => {
    const picked = signal('');
    const { el, dispose } = renderFx(() => fx(FxCard, { onPick: (v: string) => picked.set(v) }));
    await settle();
    el.querySelector('button')!.click();
    expect(picked()).toBe('picked');
    dispose();
  });

  it('unmounts the app once when Fluixi disposes it', async () => {
    const { el, dispose } = renderFx(() => fx(FxCard, {}));
    await settle();
    dispose();
    await settle();
    expect(vue.unmounts).toBe(1);
    expect(el.innerHTML).toBe('');
  });

  it('places Fluixi children in the default slot, still reactive', async () => {
    const text = signal('one');
    const { el, dispose } = renderFx(() =>
      fx(FxCard, {
        get children() {
          const b = document.createElement('b');
          insert(b, text);
          return b;
        },
      }),
    );
    await settle();
    expect(el.querySelector('article > fluixi-boundary > b')!.textContent).toBe('one');
    text.set('two');
    expect(el.querySelector('article b')!.textContent).toBe('two');
    dispose();
  });

  it('sends an error no onErrorCaptured stopped to the Fluixi ErrorBoundary', async () => {
    const Broken = defineComponent({
      setup() {
        return () => {
          throw new Error('broken');
        };
      },
    });
    const FxBroken = fromVue(Broken);
    const { el, dispose } = renderFx(() =>
      fx(ErrorBoundary, {
        fallback: (error: Error) => `caught ${error.message}`,
        get children() {
          return fx(FxBroken, {});
        },
      }),
    );
    await settle();
    expect(el.textContent).toBe('caught broken');
    dispose();
  });

  it('leaves nothing behind after 1000 mounts and disposes', async () => {
    for (let round = 0; round < 10; round++) {
      const trees = Array.from({ length: 100 }, () => renderFx(() => fx(FxCard, {})));
      await settle();
      for (const tree of trees) {
        tree.dispose();
        tree.el.remove();
      }
    }
    await settle();
    expect(vue.mounts).toBe(1000);
    expect(vue.unmounts).toBe(1000);
    expect(document.querySelectorAll('fluixi-boundary')).toHaveLength(0);
  });
});
