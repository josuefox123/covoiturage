/**
 * ==============================================================
 * Fichier :
 * useTableExport.ts
 *
 * Description :
 * Export d'un tableau en rapport Excel ou PDF : la sélection s'il y en a
 * une, sinon toutes les lignes filtrées (dans l'ordre du tri), avec les
 * filtres appliqués rappelés en tête du rapport PDF.
 *
 * Projet :
 * Zemy
 * ==============================================================
 */
import type { DataTable } from './useDataTable'
import { exportCsv, exportPdf, periodLabel } from '../utils/tableExport'

interface Options<T> {
  title: string | (() => string)
  table: DataTable<T>
  /** Libellé du filtre de période (« Date de départ »). */
  periodName?: string | (() => string)
  /** Filtres propres à la page, en clair (« Statut : actifs »). */
  filters?: () => (string | null | undefined | false)[]
  /** Totaux calculés sur les lignes exportées. */
  totals?: (rows: T[]) => string[]
  /** Appelé si le navigateur bloque l'ouverture du rapport PDF. */
  onBlocked?: () => void
}

export function useTableExport<T>(options: Options<T>) {
  return function exporter(format: 'csv' | 'pdf') {
    const { table } = options
    const selection = table.selectionCount.value > 0
    const rows = (selection ? table.selectedRows.value : table.sorted.value) as T[]
    const title = typeof options.title === 'function' ? options.title() : options.title

    const filters = [
      selection ? `Sélection : ${rows.length} ligne${rows.length > 1 ? 's' : ''}` : null,
      table.search.value.trim() ? `Recherche : « ${table.search.value.trim()} »` : null,
      periodLabel(table.dateFrom.value, table.dateTo.value, (typeof options.periodName === 'function' ? options.periodName() : options.periodName) || 'Période'),
      ...(options.filters ? options.filters() : []),
    ].filter(Boolean) as string[]

    const payload = {
      title,
      columns: table.columns.value,
      rows,
      filters,
      totals: options.totals ? options.totals(rows) : [],
    }
    if (format === 'csv') exportCsv(payload)
    else if (!exportPdf(payload)) options.onBlocked?.()
  }
}
