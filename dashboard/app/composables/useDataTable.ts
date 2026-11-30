/**
 * ==============================================================
 * Fichier :
 * useDataTable.ts
 *
 * Description :
 * État commun des tableaux du dashboard, calculé dans le navigateur sur la
 * liste complète : recherche, période (date et heure), filtres propres à la
 * page, tri par colonne, pagination et sélection de lignes (sur plusieurs
 * pages). Les composants components/table/* affichent cet état.
 *
 * Projet :
 * Zemy
 * ==============================================================
 */
import { computed, ref, unref, watch, type ComputedRef, type Ref } from 'vue'

export interface Column<T = any> {
  key: string
  label: string
  /** Valeur de la cellule (tri et export) ; par défaut row[key]. */
  value?: (row: T) => any
  sortable?: boolean
  align?: 'left' | 'right' | 'center'
  /** Texte exporté (Excel/PDF) si différent de value. */
  exportValue?: (row: T) => string | number | null | undefined
  /** Nombre ou montant : écrit brut dans Excel (additionnable), formaté dans le PDF. */
  numeric?: boolean
  /** Colonne affichée mais pas exportée (photo, actions…). */
  noExport?: boolean
  /** Colonne présente seulement dans les exports. */
  exportOnly?: boolean
  class?: string
  headerClass?: string
}

export interface DataTableOptions<T> {
  rows: Ref<T[]>
  columns: Column<T>[] | Ref<Column<T>[]> | ComputedRef<Column<T>[]>
  rowKey?: (row: T) => string
  /** Textes dans lesquels la recherche cherche. */
  searchText?: (row: T) => Array<string | number | null | undefined>
  /** Date utilisée par le filtre de période. */
  dateOf?: (row: T) => Date | string | null | undefined
  /** Filtres propres à la page (statut, type…). */
  filter?: ComputedRef<(row: T) => boolean> | Ref<(row: T) => boolean>
  defaultSort?: { key: string; dir: 'asc' | 'desc' }
  pageSize?: number
}

/** Champ du panneau de détail (TableDrawer). */
export interface DrawerItem {
  label: string
  value: string | number | null | undefined
  tone?: 'success' | 'warning' | 'danger' | 'info' | 'neutral' | 'primary'
  strong?: boolean
  mono?: boolean
  href?: string
}
export interface DrawerSection {
  title: string
  items: DrawerItem[]
}

const normaliser = (texte: unknown) =>
  String(texte ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

export function toDate(value: Date | string | null | undefined): Date | null {
  if (!value) return null
  const d = value instanceof Date ? value : new Date(value)
  return Number.isNaN(d.getTime()) ? null : d
}

const collator = new Intl.Collator('fr', { numeric: true, sensitivity: 'base' })

function comparer(a: any, b: any): number {
  if (a == null && b == null) return 0
  if (a == null) return 1
  if (b == null) return -1
  if (typeof a === 'number' && typeof b === 'number') return a - b
  if (a instanceof Date && b instanceof Date) return a.getTime() - b.getTime()
  return collator.compare(String(a), String(b))
}

export function cellValue<T>(column: Column<T>, row: T): any {
  return column.value ? column.value(row) : (row as any)?.[column.key]
}

export function useDataTable<T = any>(options: DataTableOptions<T>) {
  const rowKey = options.rowKey ?? ((row: any) => String(row?.id))

  const search = ref('')
  const dateFrom = ref('') // « AAAA-MM-JJTHH:mm » (heure locale), vide = sans limite
  const dateTo = ref('')
  const sortKey = ref(options.defaultSort?.key ?? '')
  const sortDir = ref<'asc' | 'desc'>(options.defaultSort?.dir ?? 'desc')
  const page = ref(1)
  const pageSize = ref(options.pageSize ?? 25)
  const selected = ref<Set<string>>(new Set())

  const columns = computed(() => unref(options.columns) as Column<T>[])

  const filtered = computed(() => {
    let list = options.rows.value || []
    const pageFilter = options.filter ? unref(options.filter) : null
    if (pageFilter) list = list.filter(pageFilter)

    const q = normaliser(search.value.trim())
    if (q && options.searchText) {
      const mots = q.split(/\s+/)
      list = list.filter((row) => {
        const texte = normaliser(options.searchText!(row).filter((v) => v != null).join(' '))
        return mots.every((mot) => texte.includes(mot))
      })
    }

    const debut = toDate(dateFrom.value)
    const fin = toDate(dateTo.value)
    if ((debut || fin) && options.dateOf) {
      list = list.filter((row) => {
        const d = toDate(options.dateOf!(row) as any)
        if (!d) return false
        if (debut && d < debut) return false
        if (fin && d > fin) return false
        return true
      })
    }
    return list
  })

  const sorted = computed(() => {
    const colonne = columns.value.find((c) => c.key === sortKey.value)
    if (!colonne) return filtered.value
    const sens = sortDir.value === 'asc' ? 1 : -1
    return [...filtered.value].sort((a, b) => sens * comparer(cellValue(colonne, a), cellValue(colonne, b)))
  })

  const totalPages = computed(() => Math.max(1, Math.ceil(sorted.value.length / pageSize.value)))
  const paginated = computed(() => {
    const start = (page.value - 1) * pageSize.value
    return sorted.value.slice(start, start + pageSize.value)
  })

  // Nouvelle recherche ou nouveaux filtres : retour en page 1, et la sélection ne
  // garde que les lignes encore visibles (on n'agit jamais sur une ligne cachée).
  watch([search, dateFrom, dateTo, () => (options.filter ? unref(options.filter) : null), pageSize], () => {
    page.value = 1
  })
  watch(filtered, (list) => {
    if (!selected.value.size) return
    const visibles = new Set(list.map(rowKey))
    const garde = [...selected.value].filter((k) => visibles.has(k))
    if (garde.length !== selected.value.size) selected.value = new Set(garde)
    if (page.value > totalPages.value) page.value = totalPages.value
  })

  function toggleSort(key: string) {
    if (sortKey.value === key) sortDir.value = sortDir.value === 'asc' ? 'desc' : 'asc'
    else {
      sortKey.value = key
      sortDir.value = 'asc'
    }
  }

  // --- Sélection ---
  const isSelected = (row: T) => selected.value.has(rowKey(row))
  function toggleRow(row: T) {
    const next = new Set(selected.value)
    const k = rowKey(row)
    next.has(k) ? next.delete(k) : next.add(k)
    selected.value = next
  }
  const allPageSelected = computed(() => paginated.value.length > 0 && paginated.value.every((r) => selected.value.has(rowKey(r))))
  const somePageSelected = computed(() => paginated.value.some((r) => selected.value.has(rowKey(r))))
  function togglePage() {
    const next = new Set(selected.value)
    if (allPageSelected.value) paginated.value.forEach((r) => next.delete(rowKey(r)))
    else paginated.value.forEach((r) => next.add(rowKey(r)))
    selected.value = next
  }
  function selectAllFiltered() {
    selected.value = new Set(filtered.value.map(rowKey))
  }
  function clearSelection() {
    selected.value = new Set()
  }
  const selectedRows = computed(() => sorted.value.filter((r) => selected.value.has(rowKey(r))))
  const selectionCount = computed(() => selected.value.size)

  /** Retire des lignes de la liste (après une suppression ou un archivage). */
  function removeRows(keys: Iterable<string>) {
    const aRetirer = new Set(keys)
    options.rows.value = options.rows.value.filter((r) => !aRetirer.has(rowKey(r)))
    const next = new Set([...selected.value].filter((k) => !aRetirer.has(k)))
    selected.value = next
  }

  const hasActiveFilters = computed(() => !!(search.value.trim() || dateFrom.value || dateTo.value))
  function resetFilters() {
    search.value = ''
    dateFrom.value = ''
    dateTo.value = ''
  }

  return {
    rowKey,
    columns,
    search,
    dateFrom,
    dateTo,
    sortKey,
    sortDir,
    page,
    pageSize,
    filtered,
    sorted,
    paginated,
    totalPages,
    toggleSort,
    selected,
    isSelected,
    toggleRow,
    togglePage,
    allPageSelected,
    somePageSelected,
    selectAllFiltered,
    clearSelection,
    selectedRows,
    selectionCount,
    removeRows,
    hasActiveFilters,
    resetFilters,
  }
}

export type DataTable<T = any> = ReturnType<typeof useDataTable<T>>
