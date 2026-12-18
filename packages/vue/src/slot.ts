import { defineComponent, getCurrentInstance, onBeforeUnmount, onMounted, type PropType, type VNode } from 'vue';
import { rangeEnd, rangeVNode } from './range.js';
import type { TeleportHost } from './teleport-host.js';

/**
 * Places a node Fluixi owns, the children of a Vue guest, where the guest renders its slot. The
 * Vue guests inside those children render here too, through `host`, under what the guest
 * provides.
 */
export const Slot = defineComponent({
  name: 'FluixiSlot',
  props: {
    node: { type: Object as PropType<Node>, required: true },
    host: { type: Object as PropType<TeleportHost>, default: undefined },
  },
  setup(props) {
    const instance = getCurrentInstance()!;
    const range = rangeVNode();
    onMounted(() => {
      const end = rangeEnd(props.host ? (instance.subTree.children as VNode[])[0] : instance.subTree);
      end.parentNode!.insertBefore(props.node, end);
    });
    onBeforeUnmount(() => props.node.parentNode?.removeChild(props.node));
    return () => (props.host ? [range, ...props.host.render()] : range);
  },
});
