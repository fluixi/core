<!-- Headless UI Dialog: teleported to the body, focus trapped. Opened from Fluixi; its slot is Fluixi content. -->
<script setup lang="ts">
import { Dialog, DialogPanel, DialogTitle } from '@headlessui/vue';

const props = defineProps<{ open: boolean; title: string }>();
const emit = defineEmits<{ close: [] }>();
</script>

<template>
  <Dialog :open="props.open" @close="emit('close')">
    <div class="panel">
      <DialogPanel class="panel-body">
        <DialogTitle>{{ props.title }}</DialogTitle>
        <slot />
        <button type="button" @click="emit('close')">Close</button>
      </DialogPanel>
    </div>
  </Dialog>
</template>
