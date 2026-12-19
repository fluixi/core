import { defineComponent, h, useId } from 'vue';
import { createSSRApp } from 'vue';
import { renderToString } from 'vue/server-renderer';
import { createComponent, createNativeElement, insert } from '@fluixi/dom';
import { installServerRenderer, renderToStringAsync } from '@fluixi/dom/server';
import { deferred } from '@fluixi/core';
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
  it('waits for a guest that a module still loading brings in', async () => {
    const FxCard = fromVue(Card);
    const Late = deferred(
      () => new Promise<{ default: (props: { title: string }) => unknown }>((resolve) => setTimeout(() => resolve({ default: (props) => createComponent(FxCard, props) }), 5)),
      { strategy: { kind: 'idle' } },
    );
    const html = await renderToStringAsync(() => {
      const main = createNativeElement('main');
      insert(main, createComponent(Late, { title: 'late' }));
      return main;
    });
    expect(html).toMatch(/<h2 id="fx[^"]+-0">late<\/h2><\/article><\/fluixi-boundary>/);
  });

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
    expect(html).toMatch(/<template data-fx data-fx-ssr><\/template><span[^>]*>&lt;i&gt;&amp;<\/span><!--fx\]-->/);
  });

  it('renders the default slot inside the markup, escaped by Vue', async () => {
    installServerRenderer();
    const Box = (props: { children?: unknown }) => {
      const div = createNativeElement('div');
      insert(div, () => props.children);
      return div;
    };
    const FxBox = toVue(Box);
    const html = await renderToString(createSSRApp({ render: () => h(FxBox, null, { default: () => h('b', '<i>&') }) }));
    expect(html).toMatch(/<template data-fx data-fx-ssr><\/template><div[^>]*><fluixi-boundary[^>]* data-fx-slot[^>]*><b>&lt;i&gt;&amp;<\/b><\/fluixi-boundary><\/div><!--fx\]-->/);
  });

  it('renders Fluixi inside Vue inside a Fluixi page', async () => {
    const FxLabel = toVue(Label);
    const Inner = fromVue(defineComponent({ props: { text: String }, setup: (props) => () => h('p', [h(FxLabel, { text: props.text })]) }));
    const html = await renderToStringAsync(() => createComponent(Inner, { text: 'deep' }));
    expect(html).toMatch(/<fluixi-boundary [^>]*data-fx-ssr[^>]*><p>.*<template data-fx data-fx-ssr><\/template><span[^>]*>deep<\/span><!--fx\]-->.*<\/p><\/fluixi-boundary>/);
  });
});
