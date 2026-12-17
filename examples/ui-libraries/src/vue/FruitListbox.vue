<!-- Headless UI Listbox: keyboard and focus handling. The value lives in Fluixi; changes go out as an event. -->
<script setup lang="ts">
import { Listbox, ListboxButton, ListboxOption, ListboxOptions } from '@headlessui/vue';

const props = defineProps<{ options: string[]; value: string }>();
const emit = defineEmits<{ change: [value: string] }>();
</script>

<template>
  <Listbox :model-value="props.value" @update:model-value="(value: string) => emit('change', value)">
    <div class="listbox">
      <ListboxButton>{{ props.value }}</ListboxButton>
      <ListboxOptions class="menu">
        <ListboxOption v-for="option in props.options" :key="option" v-slot="{ active }" :value="option">
          <li :class="['menu-item', { active }]">{{ option }}</li>
        </ListboxOption>
      </ListboxOptions>
    </div>
  </Listbox>
</template>
