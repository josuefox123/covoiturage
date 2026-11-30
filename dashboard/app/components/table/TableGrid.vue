<!--
==========================================================
Fichier :
TableGrid.vue

Description :
Tableau commun du dashboard : en-tête fixe, tri au clic sur les colonnes
triables, case à cocher par ligne et pour la page, ligne cliquable (ouvre
le détail), colonne d'actions à droite, chargement en lignes « squelette »
et état vide. Les cellules se personnalisent avec le slot #cell-<clé>.

Projet :
Zemy
==========================================================
-->
<template>
  <div class="overflow-x-auto">
    <table class="w-full text-left text-sm">
      <thead class="bg-background/80 sticky top-0 z-10">
        <tr class="border-b border-border">
          <th v-if="selectable" class="w-12 pl-5 pr-2 py-3">
            <input
              type="checkbox"
              class="zemy-check"
              :checked="table.allPageSelected.value"
              :indeterminate="!table.allPageSelected.value && table.somePageSelected.value"
              :disabled="loading || !table.paginated.value.length"
              aria-label="Sélectionner toutes les lignes de la page"
              @change="table.togglePage()"
            >
          </th>
          <th
            v-for="col in visibleColumns"
            :key="col.key"
            class="px-3 py-3 text-xs font-semibold text-textLight whitespace-nowrap"
            :class="[alignClass(col), col.headerClass]"
            :aria-sort="ariaSort(col)"
          >
            <button
              v-if="col.sortable"
              type="button"
              class="inline-flex items-center gap-1 hover:text-primary transition-colors"
              :class="table.sortKey.value === col.key ? 'text-primary' : ''"
              @click="table.toggleSort(col.key)"
            >
              {{ col.label }}
              <Icon :name="sortIcon(col)" class="w-3.5 h-3.5" />
            </button>
            <span v-else>{{ col.label }}</span>
          </th>
          <th v-if="$slots.actions" class="pl-3 pr-5 py-3 text-xs font-semibold text-textLight text-right whitespace-nowrap">Actions</th>
        </tr>
      </thead>

      <tbody>
        <!-- Chargement -->
        <template v-if="loading">
          <tr v-for="i in 6" :key="`sq-${i}`" class="border-b border-border/70">
            <td v-if="selectable" class="pl-5 pr-2 py-4"><div class="w-4 h-4 rounded bg-border animate-pulse"></div></td>
            <td v-for="col in visibleColumns" :key="col.key" class="px-4 py-4">
              <div class="h-3.5 rounded bg-border/80 animate-pulse" :style="{ width: `${40 + ((i * 17 + col.key.length * 7) % 50)}%` }"></div>
            </td>
            <td v-if="$slots.actions" class="px-4 py-4"><div class="h-8 w-20 ml-auto rounded-lg bg-border/80 animate-pulse"></div></td>
          </tr>
        </template>

        <!-- Vide -->
        <tr v-else-if="!table.paginated.value.length">
          <td :colspan="colspan" class="py-16 px-6 text-center">
            <div class="flex flex-col items-center">
              <div class="w-14 h-14 rounded-2xl bg-primary-light text-primary flex items-center justify-center mb-3">
                <Icon :name="emptyIcon" class="w-7 h-7" />
              </div>
              <p class="font-semibold text-text">{{ table.hasActiveFilters.value ? 'Aucun résultat pour ces filtres' : emptyTitle }}</p>
              <p class="text-sm text-textMuted mt-1 max-w-sm">
                {{ table.hasActiveFilters.value ? 'Modifiez la recherche ou la période, ou effacez les filtres.' : emptyText }}
              </p>
              <button
                v-if="table.hasActiveFilters.value"
                type="button"
                class="mt-4 text-sm font-semibold text-primary hover:text-primary-dark"
                @click="table.resetFilters()"
              >Effacer les filtres</button>
            </div>
          </td>
        </tr>

        <!-- Lignes -->
        <tr
          v-for="row in table.paginated.value"
          v-else
          :key="table.rowKey(row)"
          class="border-b border-border/70 last:border-0 transition-colors"
          :class="[
            table.isSelected(row) ? 'bg-primary-light/50' : 'hover:bg-background/70',
            clickable ? 'cursor-pointer' : ''
          ]"
          @click="onRowClick($event, row)"
        >
          <td v-if="selectable" class="pl-5 pr-2 py-3" @click.stop>
            <input
              type="checkbox"
              class="zemy-check"
              :checked="table.isSelected(row)"
              :aria-label="`Sélectionner ${rowLabel ? rowLabel(row) : 'cette ligne'}`"
              @change="table.toggleRow(row)"
            >
          </td>
          <td
            v-for="col in visibleColumns"
            :key="col.key"
            class="px-3 py-3 align-middle"
            :class="[alignClass(col), col.class]"
          >
            <slot :name="`cell-${col.key}`" :row="row">
              <span class="text-text">{{ display(col, row) }}</span>
            </slot>
          </td>
          <td v-if="$slots.actions" class="pl-3 pr-5 py-3 text-right whitespace-nowrap" @click.stop>
            <div class="inline-flex items-center gap-0.5">
              <slot name="actions" :row="row" />
            </div>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { cellValue, type Column, type DataTable } from '~/composables/useDataTable'

const props = withDefaults(defineProps<{
  table: DataTable<any>
  loading?: boolean
  selectable?: boolean
  clickable?: boolean
  rowLabel?: (row: any) => string
  emptyTitle?: string
  emptyText?: string
  emptyIcon?: string
}>(), {
  loading: false,
  selectable: true,
  clickable: true,
  emptyTitle: 'Rien à afficher pour le moment',
  emptyText: 'Les éléments apparaîtront ici dès qu\'ils seront créés.',
  emptyIcon: 'ph:list-magnifying-glass',
})

const emit = defineEmits<{ 'row-click': [row: any] }>()
const slots = defineSlots<Record<string, any>>()

const visibleColumns = computed(() => props.table.columns.value.filter((c: Column) => !c.exportOnly))
const colspan = computed(() => visibleColumns.value.length + (props.selectable ? 1 : 0) + (slots.actions ? 1 : 0))

const alignClass = (col: Column) => (col.align === 'right' ? 'text-right' : col.align === 'center' ? 'text-center' : '')

function sortIcon(col: Column) {
  if (props.table.sortKey.value !== col.key) return 'ph:caret-up-down'
  return props.table.sortDir.value === 'asc' ? 'ph:caret-up-fill' : 'ph:caret-down-fill'
}

function ariaSort(col: Column) {
  if (!col.sortable || props.table.sortKey.value !== col.key) return undefined
  return props.table.sortDir.value === 'asc' ? 'ascending' : 'descending'
}

function display(col: Column, row: any) {
  const v = cellValue(col, row)
  return v === null || v === undefined || v === '' ? '—' : v
}

/** Clic sur la ligne : ouvre le détail, sauf sur un bouton, un lien ou un champ. */
function onRowClick(event: MouseEvent, row: any) {
  if (!props.clickable) return
  const target = event.target as HTMLElement
  if (target.closest('button, a, input, select, label, textarea')) return
  emit('row-click', row)
}
</script>

<style>
.zemy-check {
  width: 1rem;
  height: 1rem;
  border-radius: 0.3rem;
  accent-color: #2563EB;
  cursor: pointer;
}
</style>
