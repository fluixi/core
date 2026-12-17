import { addDelegatedEventListener, createComponent, delegateEvents, insert, render } from '@fluixi/dom';
import { onCleanup } from '@fluixi/reactive';

delegateEvents(['click']);

export const counts = { mounts: 0, cleanups: 0 };

export function resetCounts(): void {
  counts.mounts = 0;
  counts.cleanups = 0;
}

/** What the compiler emits for a component with a label, a button and children. */
export function Item(props: { label?: string; onPress?: (e: Event) => void; children?: unknown }) {
  counts.mounts++;
  onCleanup(() => counts.cleanups++);
  const label = document.createElement('span');
  label.className = 'fx';
  insert(label, () => props.label);
  const button = document.createElement('button');
  button.className = 'fx-press';
  addDelegatedEventListener(button, 'click', props.onPress as never);
  const slot = document.createElement('i');
  insert(slot, () => props.children);
  return [label, button, slot];
}

export const fx = createComponent;

export function container(): HTMLElement {
  const el = document.createElement('div');
  document.body.append(el);
  return el;
}

export function renderFx(code: () => unknown): { el: HTMLElement; dispose: () => void } {
  const el = container();
  const dispose = render(code as never, el);
  return { el, dispose };
}

export const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

/** console.error and console.warn calls while `fn` runs; React reports its warnings there. */
export function captureWarnings(): { messages: string[]; restore(): void } {
  const messages: string[] = [];
  const error = console.error;
  const warn = console.warn;
  console.error = (...args: unknown[]) => void messages.push(args.map(String).join(' '));
  console.warn = (...args: unknown[]) => void messages.push(args.map(String).join(' '));
  return {
    messages,
    restore() {
      console.error = error;
      console.warn = warn;
    },
  };
}

/** Node names of an element's children, comments as `<!data>`. */
export function shape(el: Node): string {
  return [...el.childNodes]
    .map((n) => (n.nodeType === 8 ? `<!${(n as Comment).data}>` : n.nodeType === 3 ? `"${n.textContent}"` : (n as Element).localName))
    .join(' ');
}
