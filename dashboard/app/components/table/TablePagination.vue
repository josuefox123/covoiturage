<!--
==========================================================
Fichier :
TablePagination.vue

Description :
Pied de tableau : « 1–25 sur 342 », nombre de lignes par page et
navigation entre les pages.

Projet :
Zemy
==========================================================
-->
<template>
  <div class="px-5 py-3 border-t border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm">
    <p class="text-textLight">
      <template v-if="total">
        <span class="font-semibold text-text tabular-nums">{{ start }}–{{ end }}</span> sur
        <span class="font-semibold text-text tabular-nums">{{ total.toLocaleString('fr-FR') }}</span>
      </template>
      <template v-else>Aucune ligne</template>
    </p>

    <div class="flex items-center gap-3">
      <label class="flex items-center gap-2 text-textLight">
        <span class="hidden sm:inline">Lignes par page</span>
        <select
          v-model.number="table.pageSize.value"
          class="h-9 px-2 rounded-lg border border-border bg-card text-text text-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
        >
          <option v-for="n in [10, 25, 50, 100]" :key="n" :value="n">{{ n }}</option>
        </select>
      </label>

      <nav class="flex items-center gap-1" aria-label="Pagination">
        <button type="button" class="page-btn" :disabled="table.page.value <= 1" aria-label="Page précédente" @click="table.page.value--">
          <Icon name="ph:caret-left" class="w-4 h-4" />
        </button>
        <template v-for="(p, i) in pages" :key="i">
          <span v-if="p === '…'" class="px-1 text-textMuted">…</span>
          <button
            v-else
            type="button"
            class="page-btn tabular-nums"
            :class="p === table.page.value ? 'bg-primary text-white border-primary hover:bg-primary' : ''"
            :aria-current="p === table.page.value ? 'page' : undefined"
            @click="table.page.value = p as number"
          >{{ p }}</button>
        </template>
        <button type="button" class="page-btn" :disabled="table.page.value >= table.totalPages.value" aria-label="Page suivante" @click="table.page.value++">
          <Icon name="ph:caret-right" class="w-4 h-4" />
        </button>
      </nav>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { DataTable } from '~/composables/useDataTable'

const props = defineProps<{ table: DataTable<any> }>()

const total = computed(() => props.table.sorted.value.length)
const start = computed(() => (total.value ? (props.table.page.value - 1) * props.table.pageSize.value + 1 : 0))
const end = computed(() => Math.min(total.value, props.table.page.value * props.table.pageSize.value))

/** 1 … 4 5 6 … 20 */
const pages = computed<(number | '…')[]>(() => {
  const n = props.table.totalPages.value
  const c = props.table.page.value
  if (n <= 7) return Array.from({ length: n }, (_, i) => i + 1)
  const liste: (number | '…')[] = [1]
  if (c > 3) liste.push('…')
  for (let p = Math.max(2, c - 1); p <= Math.min(n - 1, c + 1); p++) liste.push(p)
  if (c < n - 2) liste.push('…')
  liste.push(n)
  return liste
})
</script>

<style scoped>
.page-btn {
  min-width: 2.25rem;
  height: 2.25rem;
  padding: 0 0.5rem;
  border-radius: 0.6rem;
  border: 1px solid #E1E7F3;
  background: #FFFFFF;
  color: #46506A;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.page-btn:hover:not(:disabled) {
  border-color: rgba(37, 99, 235, 0.4);
  color: #2563EB;
}
.page-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
</style>
