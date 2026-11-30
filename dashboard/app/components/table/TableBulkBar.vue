<!--
==========================================================
Fichier :
TableBulkBar.vue

Description :
Barre flottante des actions groupées, visible dès qu'une ligne est
cochée : nombre de lignes, « tout sélectionner », actions de la page
(slot par défaut), export de la sélection et annulation.

Projet :
Zemy
==========================================================
-->
<template>
  <Transition name="bulk">
    <div
      v-if="count > 0"
      class="fixed z-40 bottom-5 left-1/2 -translate-x-1/2 lg:left-[calc(50%+128px)] w-[min(94vw,880px)]"
      role="region"
      aria-label="Actions sur la sélection"
    >
      <div class="bg-ink text-white rounded-2xl shadow-frame px-3 py-2.5 flex flex-wrap items-center gap-2">
        <div class="flex items-center gap-2 pl-2 pr-3 border-r border-white/15">
          <span class="min-w-[28px] h-7 px-2 rounded-lg bg-primary text-white text-sm font-bold flex items-center justify-center tabular-nums">{{ count }}</span>
          <span class="text-sm font-semibold">sélectionné{{ count > 1 ? 's' : '' }}</span>
          <button
            v-if="count < total"
            type="button"
            class="ml-1 text-sm font-semibold text-accent hover:underline whitespace-nowrap"
            @click="table.selectAllFiltered()"
          >Tout sélectionner ({{ total.toLocaleString('fr-FR') }})</button>
        </div>

        <div class="flex flex-wrap items-center gap-1.5">
          <slot />
          <button type="button" class="bulk-btn" @click="$emit('export', 'csv')">
            <Icon name="ph:file-xls" class="w-4 h-4" /> Excel
          </button>
          <button type="button" class="bulk-btn" @click="$emit('export', 'pdf')">
            <Icon name="ph:file-pdf" class="w-4 h-4" /> PDF
          </button>
        </div>

        <button
          type="button"
          class="ml-auto w-9 h-9 rounded-lg flex items-center justify-center text-white/70 hover:text-white hover:bg-white/10"
          title="Annuler la sélection"
          @click="table.clearSelection()"
        >
          <Icon name="ph:x" class="w-5 h-5" />
        </button>
      </div>
    </div>
  </Transition>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { DataTable } from '~/composables/useDataTable'

const props = defineProps<{ table: DataTable<any> }>()
defineEmits<{ export: [format: 'csv' | 'pdf'] }>()

const count = computed(() => props.table.selectionCount.value)
const total = computed(() => props.table.filtered.value.length)
</script>

<style>
.bulk-btn {
  height: 2.25rem;
  padding: 0 0.8rem;
  border-radius: 0.6rem;
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  font-size: 0.875rem;
  font-weight: 600;
  color: #fff;
  background: rgba(255, 255, 255, 0.08);
  transition: background 0.15s;
  white-space: nowrap;
}
.bulk-btn:hover {
  background: rgba(255, 255, 255, 0.18);
}
.bulk-btn-danger {
  background: #C9372C;
}
.bulk-btn-danger:hover {
  background: #B02E24;
}
.bulk-btn-warning {
  background: #FFC20E;
  color: #13203B;
}
.bulk-btn-warning:hover {
  background: #FFD54A;
}
.bulk-enter-active,
.bulk-leave-active {
  transition: opacity 0.18s ease, transform 0.18s ease;
}
.bulk-enter-from,
.bulk-leave-to {
  opacity: 0;
  transform: translate(-50%, 12px);
}
@media (prefers-reduced-motion: reduce) {
  .bulk-enter-active,
  .bulk-leave-active {
    transition: none;
  }
}
</style>
