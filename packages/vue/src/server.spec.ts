import { defineComponent, h, useId } from 'vue';
import { createSSRApp } from 'vue';
import { renderToString } from 'vue/server-renderer';
import { createComponent, createNativeElement, insert } from '@fluixi/dom';
import { installServerRenderer, renderToStringAsync } from '@fluixi/dom/server';
import { fromVue } from './from-vue.js';
import { toVue } from './to-vue.js';

const Card = defineComponent({
  props: { title: String },
  setup(props) {
    const id = useId();
    return () => h('article', { 'aria-labelledby': id }, [h('h2', { id }, props.title)]);
  },
});

describe('fromVue in a Node server render', () => {
  it('writes the guest markup in the boundary, escaped by Vue', async () => {
    const FxCard = fromVue(Card);
    const html = await renderToStringAsync(() => createComponent(FxCard, { title: '<b>&' }));
    expect(html).toMatch(/^<fluixi-boundary [^>]*data-fx-ssr=""[^>]*style="display:contents"/);
    expect(html).toContain('&lt;b&gt;&amp;</h2></article></fluixi-boundary>');
  });
});

function Label(props: { text: string }) {
  const span = createNativeElement('span');
  insert(span, () => props.text);
  return span;
}

describe('toVue in a Node server render', () => {
  it('renders the markup, escaped', async () => {
    installServerRenderer();
    const FxLabel = toVue(Label);
    const html = await renderToString(createSSRApp({ render: () => h(FxLabel, { text: '<i>&' }) }));
    expect(html).toMatch(/<fluixi-boundary style="display:contents" data-fx-ssr><span[^>]*>&lt;i&gt;&amp;<\/span><\/fluixi-boundary>/);
  });

  it('renders Fluixi inside Vue inside a Fluixi page', async () => {
    const FxLabel = toVue(Label);
    const Inner = fromVue(defineComponent({ props: { text: String }, setup: (props) => () => h('p', [h(FxLabel, { text: props.text })]) }));
    const html = await renderToStringAsync(() => createComponent(Inner, { text: 'deep' }));
    expect(html).toMatch(/<fluixi-boundary [^>]*data-fx-ssr[^>]*><p>.*<fluixi-boundary [^>]*data-fx-ssr><span[^>]*>deep<\/span><\/fluixi-boundary>.*<\/p><\/fluixi-boundary>/);
  });
});
