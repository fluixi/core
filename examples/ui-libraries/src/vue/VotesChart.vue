<!-- vue-chartjs: a canvas chart, updated from the votes Fluixi passes. -->
<script setup lang="ts">
import { computed } from 'vue';
import { Bar } from 'vue-chartjs';
import { BarElement, CategoryScale, Chart, LinearScale } from 'chart.js';

Chart.register(BarElement, CategoryScale, LinearScale);

const props = defineProps<{ votes: Record<string, number> }>();
const data = computed(() => ({
  labels: Object.keys(props.votes),
  datasets: [{ label: 'Votes', data: Object.values(props.votes), backgroundColor: '#16a34a' }],
}));
const options = { animation: false as const, maintainAspectRatio: false };
</script>

<template>
  <div class="chart">
    <Bar :data="data" :options="options" />
  </div>
</template>
