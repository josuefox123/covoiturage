<!--
==========================================================
Fichier :
RevenueChart.vue

Description :
Courbe des 7 derniers jours, au choix : revenus (FCFA) ou trajets publiés.
Les deux séries viennent de l'API (charts.revenue_7d et charts.rides_7d).
Le total de la période est affiché au-dessus de la courbe.

Projet :
Zemy
==========================================================
-->
<template>
  <div class="bg-card rounded-card shadow-card p-5 sm:p-6">
    <div class="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-4 mb-2">
      <div class="flex items-start gap-3">
        <div class="w-10 h-10 rounded-xl bg-primary-light text-primary flex items-center justify-center flex-shrink-0">
          <Icon name="ph:chart-line-up-fill" class="w-5 h-5" />
        </div>
        <div>
          <h3 class="text-lg font-bold text-text leading-tight">{{ current.title }}</h3>
          <p class="text-sm text-textMuted mt-0.5">
            Total sur 7 jours :
            <span class="font-bold text-text tabular-nums">{{ current.format(total) }}</span>
          </p>
        </div>
      </div>
      <div class="flex self-start bg-background rounded-xl p-1" role="tablist" aria-label="Donnée affichée">
        <button
          v-for="option in options"
          :key="option.key"
          role="tab"
          :aria-selected="mode === option.key"
          @click="mode = option.key"
          :class="[
            'px-3.5 py-1.5 text-sm font-semibold rounded-lg transition-colors',
            mode === option.key ? 'bg-primary text-white shadow-active' : 'text-textLight hover:text-primary'
          ]"
        >{{ option.label }}</button>
      </div>
    </div>

    <div v-if="loading" class="h-[280px] flex items-end gap-2 px-2 pb-6 animate-pulse">
      <div v-for="(h, i) in [45, 70, 55, 85, 60, 75, 50]" :key="i" class="bg-border/70 rounded-t-lg flex-1" :style="{ height: `${h}%` }"></div>
    </div>

    <ClientOnly v-else>
      <div ref="chartRef" class="zemy-area w-full h-[280px] -mx-1"></div>
    </ClientOnly>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount, watch } from 'vue'

interface Point { x: string; y: number }

const props = defineProps({
  revenue: { type: Array as () => Point[], default: () => [] },
  rides: { type: Array as () => Point[], default: () => [] },
  loading: { type: Boolean, default: false }
})

const fcfa = (v: number) => `${new Intl.NumberFormat('fr-FR').format(Math.round(v))} FCFA`
const count = (v: number) => `${new Intl.NumberFormat('fr-FR').format(v)} trajet${v > 1 ? 's' : ''}`

const options = [
  { key: 'revenue', label: 'Revenus', title: 'Revenus des 7 derniers jours', name: 'Revenus', format: fcfa },
  { key: 'rides', label: 'Trajets', title: 'Trajets publiés sur 7 jours', name: 'Trajets', format: count },
] as const

const mode = ref<'revenue' | 'rides'>('revenue')
const current = computed(() => options.find((o) => o.key === mode.value)!)
const points = computed<Point[]>(() => (mode.value === 'revenue' ? props.revenue : props.rides) || [])
const total = computed(() => points.value.reduce((sum, p) => sum + (Number(p.y) || 0), 0))

const chartRef = ref<HTMLElement | null>(null)
let chart: any = null

const shortNumber = (value: number) => {
  if (value >= 1000000) return `${(value / 1000000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} M`
  if (value >= 1000) return `${(value / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} k`
  return `${Math.round(value)}`
}

const getChartOptions = (): any => ({
  chart: {
    type: 'area' as const,
    height: 280,
    fontFamily: 'inherit',
    toolbar: { show: false },
    zoom: { enabled: false },
    animations: { enabled: true, easing: 'easeinout', speed: 600 }
  },
  series: [{ name: current.value.name, data: points.value.map((d) => d.y) }],
  colors: ['#2563EB'],
  fill: {
    type: 'gradient',
    gradient: { shadeIntensity: 1, opacityFrom: 0.35, opacityTo: 0.02, stops: [0, 95] }
  },
  dataLabels: { enabled: false },
  stroke: { curve: 'smooth', width: 3, lineCap: 'round' },
  markers: {
    size: 0,
    strokeColors: '#FFFFFF',
    strokeWidth: 3,
    hover: { size: 7 }
  },
  xaxis: {
    categories: points.value.map((d) => d.x),
    axisBorder: { show: false },
    axisTicks: { show: false },
    crosshairs: { stroke: { color: '#2563EB', width: 1, dashArray: 4 } },
    labels: { style: { colors: '#667089', fontSize: '12px', fontWeight: 500 } },
    tooltip: { enabled: false }
  },
  yaxis: {
    min: 0,
    forceNiceScale: true,
    labels: {
      style: { colors: '#667089', fontSize: '12px', fontWeight: 500 },
      formatter: (value: number) => (mode.value === 'revenue' ? shortNumber(value) : `${Math.round(value)}`)
    }
  },
  grid: {
    borderColor: '#E7ECF6',
    strokeDashArray: 0,
    xaxis: { lines: { show: false } },
    yaxis: { lines: { show: true } },
    padding: { top: 8, right: 8, bottom: 0, left: 8 }
  },
  tooltip: {
    // Pastille bleue au-dessus du point survolé
    custom: ({ series, seriesIndex, dataPointIndex }: any) => {
      const value = series[seriesIndex][dataPointIndex]
      const day = points.value[dataPointIndex]?.x ?? ''
      return `<div class="zemy-tooltip"><span>${day}</span><strong>${current.value.format(value)}</strong></div>`
    }
  }
})

const initChart = async () => {
  if (!import.meta.client || !chartRef.value) return
  try {
    const ApexCharts = (await import('apexcharts')).default
    if (chart) chart.destroy()
    chart = new ApexCharts(chartRef.value, getChartOptions())
    await chart.render()
  } catch (e) {
    console.error('Failed to render chart', e)
  }
}

// Changement de données (actualisation) ou de mode : on redessine.
watch([() => props.revenue, () => props.rides, mode], () => {
  if (chart && import.meta.client) {
    chart.updateOptions(getChartOptions(), true, true)
  }
}, { deep: true })

watch(() => props.loading, (newVal) => {
  if (!newVal) setTimeout(initChart, 100)
})

onMounted(() => {
  if (!props.loading) initChart()
})

onBeforeUnmount(() => {
  if (chart) {
    chart.destroy()
    chart = null
  }
})
</script>

<style>
/* Info-bulle de la courbe (rendue par ApexCharts hors du composant) */
.zemy-area .apexcharts-tooltip {
  border: 0 !important;
  background: transparent !important;
  box-shadow: none !important;
}
.zemy-tooltip {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  padding: 8px 12px;
  border-radius: 12px;
  background: #2563EB;
  color: #FFFFFF;
  box-shadow: 0 10px 22px -8px rgba(37, 99, 235, 0.65);
  font-variant-numeric: tabular-nums;
}
.zemy-tooltip span {
  font-size: 11px;
  opacity: 0.85;
}
.zemy-tooltip strong {
  font-size: 14px;
  font-weight: 700;
}
</style>
