import { createElement, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { BOUNDARY_TAG, type Container, propsBridge, type PropsBridge, styleBoundaries } from '@fluixi/core/interop';
import { mount } from '@fluixi/dom';
import { keepAfter } from './keep-after.js';

export interface ToReactOptions {
  /** `auto` places the component's nodes among its React siblings; `boundary` wraps them in `<fluixi-boundary>`. */
  container?: Container;
}

type FluixiComponent<P> = (props: P) => unknown;

/**
 * A Fluixi component as a React component.
 *
 * With no container, React renders a `<template>` and the component's nodes follow it in the
 * same parent, so `ul > li` and flex or grid layout see them as written. Props reach the
 * component as getters, each updating on its own; function props stay the same function for
 * the component's life and call React's latest one. React children arrive as a node the
 * component places through `props.children`.
 */
export function toReact<P extends object>(component: FluixiComponent<P>, options: ToReactOptions = {}) {
  const wrapped = options.container === 'boundary';

  function FluixiComponent(props: P & { children?: ReactNode }) {
    const host = useRef<Element>(null);
    const bridge = useRef<PropsBridge<P>>(null);
    const [slot] = useState(() =>
      typeof document === 'undefined' ? null : document.createElement(BOUNDARY_TAG),
    );
    const { children, ...rest } = props;
    const next = rest as Record<string, unknown>;
    if (children !== undefined && slot) next.children = slot;

    useLayoutEffect(() => {
      styleBoundaries();
      const anchor = host.current!;
      const parent = wrapped ? anchor : anchor.parentNode!;
      const before = wrapped ? null : anchor.nextSibling;
      const own = propsBridge<P>();
      own.write(next);
      bridge.current = own;
      const dispose = mount(() => component(own.props), { parent, before });
      const stop = wrapped ? undefined : keepAfter(anchor, anchor.nextSibling!, before ? before.previousSibling! : parent.lastChild!);
      return () => {
        stop?.();
        dispose();
        bridge.current = null;
      };
    }, []);

    useLayoutEffect(() => {
      bridge.current?.write(next);
    });

    const portal = children !== undefined && slot ? createPortal(children, slot) : null;
    const anchor = wrapped
      ? createElement(BOUNDARY_TAG, { ref: host })
      : createElement('template', { ref: host });
    return portal ? [anchor, portal] : anchor;
  }

  FluixiComponent.displayName = `Fluixi(${component.name || 'Component'})`;
  return FluixiComponent;
}
