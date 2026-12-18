import { createApp, defineComponent, h, inject, onMounted, onUnmounted, provide, ref, type InjectionKey, type Ref } from 'vue';
import { ErrorBoundary, insert } from '@fluixi/dom';
import { createContext as createFxContext, useContext as useFxContext } from '@fluixi/core';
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

describe('Vue provide/inject across Fluixi children', () => {
  const Tone: InjectionKey<Ref<string>> = Symbol('tone');
  const ToneProvider = defineComponent({
    props: { tone: { type: String, required: true } },
    setup(props, { slots }) {
      const tone = ref(props.tone);
      provide(Tone, tone);
      return () => {
        tone.value = props.tone;
        return h('div', { class: 'theme' }, slots.default?.());
      };
    },
  });
  const ToneLabel = defineComponent({
    setup() {
      const tone = inject(Tone, null);
      if (!tone) throw new Error('ToneLabel must be used within ToneProvider');
      return () => h('em', tone.value);
    },
  });

  it('Vue > Fluixi > Vue: the inner component injects what the outer provides', async () => {
    const FxProvider = fromVue(ToneProvider);
    const FxLabel = fromVue(ToneLabel);
    const tone = signal('dark');
    const on = signal(true);
    const warnings = captureWarnings();
    const { el, dispose } = renderFx(() =>
      fx(FxProvider, {
        get tone() { return tone(); },
        get children() {
          const p = document.createElement('p');
          insert(p, () => (on() ? fx(FxLabel, {}) : null));
          return p;
        },
      }),
    );
    await settle();
    expect(el.querySelector('.theme p em')!.textContent).toBe('dark');
    tone.set('light');
    await settle();
    expect(el.querySelector('.theme p em')!.textContent).toBe('light');
    on.set(false);
    await settle();
    expect(el.querySelector('em')).toBeNull();
    on.set(true);
    await settle();
    expect(el.querySelector('.theme p em')!.textContent).toBe('light');
    dispose();
    await settle();
    warnings.restore();
    expect(el.innerHTML).toBe('');
    expect(warnings.messages).toEqual([]);
  });

  it('Vue app > Fluixi > Vue: the inner component injects what the app provides', async () => {
    const FxLabel = fromVue(ToneLabel);
    const Bridge = toVue(() => {
      const b = document.createElement('b');
      insert(b, () => fx(FxLabel, {}));
      return b;
    });
    const el = container();
    const warnings = captureWarnings();
    const app = createApp({ setup: () => { provide(Tone, ref('app')); return () => h('main', [h(Bridge)]); } });
    app.mount(el);
    await settle();
    expect(el.querySelector('main b em')!.textContent).toBe('app');
    app.unmount();
    await settle();
    warnings.restore();
    expect(warnings.messages).toEqual([]);
  });

  it('an error in the inner component reaches its own Fluixi boundary', async () => {
    const FxProvider = fromVue(ToneProvider);
    const Broken = defineComponent({ setup() { throw new Error('broken'); } });
    const FxBroken = fromVue(Broken);
    const warnings = captureWarnings();
    const { el, dispose } = renderFx(() =>
      fx(FxProvider, {
        tone: 'dark',
        get children() {
          return fx(ErrorBoundary, {
            fallback: () => {
              const s = document.createElement('s');
              s.textContent = 'caught';
              return s;
            },
            get children() {
              return fx(FxBroken, {});
            },
          });
        },
      }),
    );
    await settle();
    warnings.restore();
    expect(el.querySelector('.theme s')!.textContent).toBe('caught');
    dispose();
  });
});

describe('Fluixi context across a Vue slot', () => {
  it('a Fluixi component in the slot of another reads its context, and follows it when shown again', async () => {
    const Group = createFxContext<string | undefined>(undefined, 'group');
    let mounts = 0;
    let cleanups = 0;
    function FxPanelView(props: { open?: boolean; children?: unknown }) {
      const div = document.createElement('div');
      div.className = 'panel';
      insert(div, () => (props.open ? Group.Provider({ value: 'shown', get children() { return props.children; } }) : null));
      return div;
    }
    function FxMemberView() {
      mounts++;
      onCleanup(() => cleanups++);
      const b = document.createElement('b');
      b.textContent = useFxContext(Group) ?? 'none';
      return b;
    }
    const FxPanel = toVue(FxPanelView);
    const FxMember = toVue(FxMemberView);
    const open = ref(true);
    const el = container();
    const warnings = captureWarnings();
    const app = createApp({ setup: () => () => h(FxPanel, { open: open.value }, { default: () => h('p', [h(FxMember)]) }) });
    app.mount(el);
    await settle();
    expect(el.querySelector('.panel p b')!.textContent).toBe('shown');
    expect(mounts).toBe(1);
    open.value = false;
    await settle();
    expect(el.querySelector('.panel p')).toBeNull();
    open.value = true;
    await settle();
    expect(el.querySelector('.panel p b')!.textContent).toBe('shown');
    expect(el.querySelectorAll('b')).toHaveLength(1);
    expect(mounts).toBe(2);
    expect(cleanups).toBe(1);
    app.unmount();
    await settle();
    warnings.restore();
    expect(cleanups).toBe(2);
    expect(warnings.messages).toEqual([]);
  });
});
