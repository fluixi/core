import { defineComponent, getCurrentInstance, onBeforeUnmount, onMounted, type PropType } from 'vue';
import { rangeEnd, rangeVNode } from './range.js';

/** Places a node Fluixi owns, the children of a Vue guest, where the guest renders its slot. */
export const Slot = defineComponent({
  name: 'FluixiSlot',
  props: { node: { type: Object as PropType<Node>, required: true } },
  setup(props) {
    const instance = getCurrentInstance()!;
    onMounted(() => {
      const end = rangeEnd(instance.subTree);
      end.parentNode!.insertBefore(props.node, end);
    });
    onBeforeUnmount(() => props.node.parentNode?.removeChild(props.node));
    return rangeVNode;
  },
});
