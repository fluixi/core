import { createApp, defineComponent, h, onMounted, onUnmounted, ref } from 'vue';
import { insert } from '@fluixi/dom';
import { onCleanup, signal } from '@fluixi/reactive';
import { captureWarnings, container, counts, fx, Item, renderFx, resetCounts, settle } from '../test/fixtures.js';
import { fromVue } from './from-vue.js';
import { toVue } from './to-vue.js';

const vue = { mounts: 0, unmounts: 0 };

const Panel = defineComponent({
  props: { title: String },
  setup(props, { slots }) {
    onMounted(() => vue.mounts++);
    onUnmounted(() => vue.unmounts++);
    return () => h('section', { title: props.title }, slots.default?.());
  },
});

describe('nested boundaries', () => {
  beforeEach(() => {
    resetCounts();
    vue.mounts = vue.unmounts = 0;
  });

  it('Fluixi > Vue > Fluixi: each tree owns its part, disposed once from the top', async () => {
    const FxItem = toVue(Item);
    const Middle = defineComponent({
      props: { title: String },
      setup: (props) => () => h(Panel, { title: props.title }, { default: () => h(FxItem, { label: 'inner' }) }),
    });
    const FxMiddle = fromVue(Middle);
    const title = signal('a');
    const warnings = captureWarnings();
    const { el, dispose } = renderFx(() => fx(FxMiddle, { get title() { return title(); } }));
    await settle();
    expect(el.querySelector('section span.fx')!.textContent).toBe('inner');
    title.set('b');
    await settle();
    expect(el.querySelector('section')!.title).toBe('b');
    expect(counts.mounts).toBe(1);
    dispose();
    await settle();
    warnings.restore();
    expect(counts.cleanups).toBe(1);
    expect(vue.unmounts).toBe(1);
    expect(el.innerHTML).toBe('');
    expect(warnings.messages).toEqual([]);
  });

  it('Vue > Fluixi > Vue: each tree owns its part, disposed once from the top', async () => {
    let inner = 0;
    const FxPanel = fromVue(Panel);
    function Bridge(props: { label?: string }) {
      onCleanup(() => inner++);
      const b = document.createElement('b');
      insert(b, () => props.label);
      return [b, fx(FxPanel, { title: 'deep' })];
    }
    const Outer = toVue(Bridge);
    const label = ref('a');
    const el = container();
    const warnings = captureWarnings();
    const app = createApp(defineComponent({ render: () => h('main', [h(Outer, { label: label.value })]) }));
    app.mount(el);
    await settle();
    expect(el.querySelector('main section[title="deep"]')).not.toBeNull();
    label.value = 'b';
    await settle();
    expect(el.querySelector('main b')!.textContent).toBe('b');
    expect(vue.mounts).toBe(1);
    app.unmount();
    await settle();
    warnings.restore();
    expect(inner).toBe(1);
    expect(vue.unmounts).toBe(1);
    expect(el.innerHTML).toBe('');
    expect(warnings.messages).toEqual([]);
  });

  it('passes children through two boundaries', async () => {
    const FxItem = toVue(Item);
    const Middle = defineComponent({
      setup: (_, { slots }) => () => h(FxItem, { label: 'mid' }, { default: () => slots.default?.() }),
    });
    const FxMiddle = fromVue(Middle);
    const text = signal('one');
    const { el, dispose } = renderFx(() =>
      fx(FxMiddle, {
        get children() {
          const u = document.createElement('u');
          insert(u, text);
          return u;
        },
      }),
    );
    await settle();
    expect(el.querySelector('i u')!.textContent).toBe('one');
    text.set('two');
    expect(el.querySelector('i u')!.textContent).toBe('two');
    dispose();
  });
});
