import { defineComponent, h, onErrorCaptured, shallowReactive, Teleport, type VNode } from 'vue';

interface Guest {
  target: Element;
  render(): VNode;
}

/**
 * Where Vue guests nested in another Vue guest's Fluixi children render: teleports of the outer
 * app, so `inject` finds what it provides. Filled before the outer app mounts, since the nested
 * guests mount first; the outer app renders what it holds through `render()`.
 */
export class TeleportHost {
  private readonly guests = shallowReactive(new Map<string, Guest>());

  set(key: string, guest: Guest): void {
    this.guests.set(key, guest);
  }

  delete(key: string): void {
    this.guests.delete(key);
  }

  /** The teleports, for the outer app's render. Reading them makes it render again on a change. */
  render(): VNode[] {
    return [...this.guests].map(([key, guest]) => h(Teleport, { key, to: guest.target }, [guest.render()]));
  }
}

/** Stops a nested guest's errors at its own boundary, which hands them to Fluixi. */
export const Catch = defineComponent({
  name: 'FluixiCatch',
  props: { onError: { type: Function, required: true } },
  setup(props, { slots }) {
    onErrorCaptured((error) => {
      (props.onError as (error: unknown) => void)(error);
      return false;
    });
    return () => slots.default?.();
  },
});
