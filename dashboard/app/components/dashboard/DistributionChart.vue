<!--
==========================================================
Fichier :
DistributionChart.vue

Description :
Composant / Vue de l'application Dashboard Zemy.

Projet :
Zemy
==========================================================
-->
<template>
  <div class="bg-card rounded-card shadow-card p-5 sm:p-6 flex flex-col">
    <h3 class="text-lg font-bold text-text mb-2">{{ title }}</h3>
    
    <div v-if="loading" class="flex-1 flex items-center justify-center">
      <div class="w-48 h-48 rounded-full border-[16px] border-border animate-pulse"></div>
    </div>

    <ClientOnly v-else>
      <div class="flex-1 flex flex-col justify-center">
        <div ref="chartRef" class="w-full min-h-[250px]"></div>
      </div>
    </ClientOnly>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount, watch } from 'vue'

const props = defineProps({
  title: { type: String, required: true },
  labels: { type: Array, required: true },
  series: { type: Array, required: true },
  colors: { type: Array, default: () => ['#2563EB', '#13203B', '#FFC20E', '#0E8A5F', '#C9372C'] },
  loading: { type: Boolean, default: false }
})

const chartRef = ref<HTMLElement | null>(null)
let chart: any = null

const getChartOptions = (labels: any[], series: any[], colors: any[]): any => ({
  chart: {
    type: 'donut' as const,
    height: 250,
    fontFamily: 'inherit',
    animations: { enabled: true, easing: 'easeinout', speed: 800 }
  },
  labels,
  series,
  colors,
  plotOptions: {
    pie: {
      donut: {
        size: '75%',
        labels: {
          show: true,
          name: {
            fontSize: '14px',
            color: '#667089'
          },
          value: {
            fontSize: '26px',
            fontWeight: 800,
            color: '#13203B',
            formatter: (val: number) => new Intl.NumberFormat('fr-FR').format(Number(val) || 0)
          },
          total: {
            show: true,
            showAlways: false,
            label: 'Total',
            fontSize: '14px',
            color: '#667089',
            formatter: (w: any) => {
              return new Intl.NumberFormat('fr-FR').format(w.globals.seriesTotals.reduce((a: number, b: number) => a + b, 0))
            }
          }
        }
      }
    }
  },
  dataLabels: { enabled: false },
  stroke: { width: 3, colors: ['#FFFFFF'] },
  legend: {
    position: 'bottom',
    horizontalAlign: 'center',
    fontSize: '13px',
    fontWeight: 600,
    labels: { colors: '#46506A' },
    markers: { radius: 12, size: 6 },
    itemMargin: { horizontal: 10, vertical: 5 }
  },
  tooltip: {
    theme: 'light',
    y: {
      formatter: (val: number) => val
    }
  }
})

const initChart = async () => {
  if (!import.meta.client || !chartRef.value) return
  try {
    const ApexCharts = (await import('apexcharts')).default
    if (chart) {
      chart.destroy()
    }
    chart = new ApexCharts(chartRef.value, getChartOptions(props.labels, props.series, props.colors))
    await chart.render()
  } catch (e) {
    console.error('Failed to render chart', e)
  }
}

watch(() => [props.labels, props.series, props.colors], ([newLabels, newSeries, newColors]) => {
  if (chart && import.meta.client) {
    chart.updateOptions({
      labels: newLabels,
      colors: newColors
    }, false, true)
    chart.updateSeries(newSeries, true)
  }
}, { deep: true })

watch(() => props.loading, (newVal) => {
  if (!newVal) {
    setTimeout(initChart, 100)
  }
})

onMounted(() => {
  if (!props.loading) {
    initChart()
  }
})

onBeforeUnmount(() => {
  if (chart) {
    chart.destroy()
    chart = null
  }
})
</script>
