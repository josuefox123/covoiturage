<!--
==========================================================
Fichier :
TableToolbar.vue

Description :
Barre au-dessus d'un tableau : recherche, filtres propres à la page
(slot #filters), période (date et heure), export du rapport (Excel ou
PDF, sur les lignes filtrées ou sur la sélection) et actualisation.

Projet :
Zemy
==========================================================
-->
<template>
  <div class="p-4 border-b border-border flex flex-col lg:flex-row lg:flex-wrap lg:items-center gap-3">
    <!-- La recherche garde une largeur lisible : s'il y a beaucoup de filtres, ils passent à la ligne -->
    <div class="relative flex-1 min-w-0 lg:min-w-[260px] lg:max-w-md">
      <Icon name="ph:magnifying-glass" class="absolute left-3.5 top-1/2 -translate-y-1/2 text-textMuted w-4 h-4 pointer-events-none" />
      <input
        v-model="table.search.value"
        type="search"
        :placeholder="searchPlaceholder"
        :aria-label="searchPlaceholder"
        class="w-full h-10 pl-10 pr-4 rounded-xl border border-border bg-card text-sm placeholder:text-textMuted focus:outline-none focus:ring-4 focus:ring-primary/10 focus:border-primary/50 transition"
      >
    </div>

    <div class="flex flex-wrap items-center gap-2 lg:ml-auto">
      <slot name="filters" />

      <TablePeriod
        v-if="periodLabel"
        v-model:from="table.dateFrom.value"
        v-model:to="table.dateTo.value"
        :label="periodLabel"
      />

      <!-- Export -->
      <div ref="exportRoot" class="relative">
        <button
          type="button"
          class="h-10 inline-flex items-center gap-2 px-3.5 rounded-xl border border-border bg-card text-sm font-semibold text-textLight hover:text-primary hover:border-primary/40 transition-colors"
          :aria-expanded="exportOpen"
          :disabled="loading"
          @click="exportOpen = !exportOpen"
        >
          <Icon name="ph:download-simple" class="w-4 h-4" />
          Exporter
        </button>
        <div v-if="exportOpen" class="absolute right-0 mt-2 w-72 bg-card rounded-2xl shadow-frame border border-border p-2 z-30" role="menu">
          <p class="px-3 pt-1 pb-2 text-xs font-semibold text-textMuted">
            {{ scopeLabel }}
          </p>
          <button type="button" role="menuitem" class="export-item" @click="choose('csv')">
            <span class="export-icon bg-success/10 text-success"><Icon name="ph:file-xls-fill" class="w-5 h-5" /></span>
            <span><span class="block font-semibold text-text">Excel</span><span class="block text-xs text-textMuted">Fichier .csv, à ouvrir dans Excel</span></span>
          </button>
          <button type="button" role="menuitem" class="export-item" @click="choose('pdf')">
            <span class="export-icon bg-error/10 text-error"><Icon name="ph:file-pdf-fill" class="w-5 h-5" /></span>
            <span><span class="block font-semibold text-text">PDF</span><span class="block text-xs text-textMuted">Rapport mis en page, à imprimer</span></span>
          </button>
        </div>
      </div>

      <button
        v-if="refreshable"
        type="button"
        class="h-10 w-10 inline-flex items-center justify-center rounded-xl border border-border bg-card text-textLight hover:text-primary hover:border-primary/40 transition-colors"
        title="Actualiser"
        :disabled="loading"
        @click="$emit('refresh')"
      >
        <Icon name="ph:arrows-clockwise" class="w-4 h-4" :class="{ 'animate-spin': loading }" />
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import type { DataTable } from '~/composables/useDataTable'

const props = withDefaults(defineProps<{
  table: DataTable<any>
  searchPlaceholder?: string
  /** Libellé du filtre de période (« Date de départ »…) ; vide = pas de filtre de période. */
  periodLabel?: string
  loading?: boolean
  refreshable?: boolean
}>(), {
  searchPlaceholder: 'Rechercher…',
  periodLabel: '',
  loading: false,
  refreshable: true,
})

const emit = defineEmits<{ export: [format: 'csv' | 'pdf']; refresh: [] }>()

const exportOpen = ref(false)
const exportRoot = ref<HTMLElement | null>(null)

const scopeLabel = computed(() => {
  const n = props.table.selectionCount.value
  if (n) return `Rapport des ${n} ligne${n > 1 ? 's' : ''} sélectionnée${n > 1 ? 's' : ''}`
  const total = props.table.filtered.value.length
  return `Rapport des ${total} ligne${total > 1 ? 's' : ''} affichée${total > 1 ? 's' : ''} (filtres appliqués)`
})

function choose(format: 'csv' | 'pdf') {
  exportOpen.value = false
  emit('export', format)
}

function onDocClick(e: MouseEvent) {
  if (exportOpen.value && exportRoot.value && !exportRoot.value.contains(e.target as Node)) exportOpen.value = false
}
onMounted(() => document.addEventListener('mousedown', onDocClick))
onBeforeUnmount(() => document.removeEventListener('mousedown', onDocClick))
</script>

<style scoped>
.export-item {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.6rem 0.75rem;
  border-radius: 0.75rem;
  text-align: left;
  font-size: 0.875rem;
}
.export-item:hover {
  background: #F4F7FE;
}
.export-icon {
  width: 2.25rem;
  height: 2.25rem;
  border-radius: 0.65rem;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
</style>
