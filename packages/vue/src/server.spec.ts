import { defineComponent, h, useId } from 'vue';
import { createComponent } from '@fluixi/dom';
import { renderToStringAsync } from '@fluixi/dom/server';
import { fromVue } from './from-vue.js';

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
