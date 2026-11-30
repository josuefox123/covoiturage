/**
 * ==============================================================
 * Fichier :
 * tableExport.ts
 *
 * Description :
 * Rapports des tableaux du dashboard :
 * - Excel : fichier CSV lisible directement par Excel en français
 *   (séparateur « ; », accents conservés grâce au BOM UTF-8) ;
 * - PDF : rapport mis en page (titre, date, filtres, nombre de lignes,
 *   totaux) ouvert dans un nouvel onglet, prêt à imprimer ou à enregistrer
 *   en PDF.
 *
 * Projet :
 * Zemy
 * ==============================================================
 */
import { cellValue, type Column } from '../composables/useDataTable'

export interface ExportOptions<T> {
  /** Titre du rapport et base du nom de fichier (« Trajets »). */
  title: string
  columns: Column<T>[]
  rows: T[]
  /** Filtres appliqués, affichés en tête du rapport PDF. */
  filters?: string[]
  /** Lignes de total affichées sous le tableau PDF (« Montant total : 125 000 FCFA »). */
  totals?: string[]
}

function texteCellule<T>(column: Column<T>, row: T): string {
  const v = column.exportValue ? column.exportValue(row) : cellValue(column, row)
  if (v === null || v === undefined) return ''
  if (typeof v === 'boolean') return v ? 'Oui' : 'Non'
  return String(v)
}

/** Valeur numérique brute pour Excel (« 7150 », « 12,5 » en décimal français). */
function nombreBrut<T>(column: Column<T>, row: T): string {
  const v = cellValue(column, row)
  if (v === null || v === undefined || v === '') return ''
  const n = Number(v)
  return Number.isFinite(n) ? String(n).replace('.', ',') : String(v)
}

const colonnesExport = <T>(columns: Column<T>[]) => columns.filter((c) => !c.noExport)

function horodatage() {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}h${p(d.getMinutes())}`
}

function nomFichier(title: string, extension: string) {
  const base = title.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase()
  return `zemy-${base}-${horodatage()}.${extension}`
}

/** Télécharge un fichier CSV pour Excel. */
export function exportCsv<T>({ title, columns, rows }: ExportOptions<T>) {
  const cols = colonnesExport(columns)
  const echapper = (v: string) => (/[";\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)
  const lignes = [
    cols.map((c) => echapper(c.label)).join(';'),
    ...rows.map((row) => cols.map((c) => echapper(c.numeric ? nombreBrut(c, row) : texteCellule(c, row))).join(';')),
  ]
  const blob = new Blob(['﻿' + lignes.join('\r\n')], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = nomFichier(title, 'csv')
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

const html = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** Ouvre un rapport imprimable (Imprimer → « Enregistrer au format PDF »). */
export function exportPdf<T>({ title, columns, rows, filters = [], totals = [] }: ExportOptions<T>): boolean {
  const cols = colonnesExport(columns)
  const fenetre = window.open('', '_blank')
  if (!fenetre) return false
  const genereLe = new Date().toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' })
  const alignement = (c: Column<T>) => (c.align === 'right' ? 'right' : c.align === 'center' ? 'center' : 'left')
  const logo = `${window.location.origin}/images/logozemy.png`

  fenetre.document.write(`<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8">
<title>${html(title)} – rapport Zemy</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Figtree:wght@400;600;700;800&display=swap">
<style>
  @page { size: A4 landscape; margin: 14mm 12mm; }
  * { box-sizing: border-box; }
  body { font-family: Figtree, system-ui, sans-serif; color: #13203B; margin: 0; padding: 24px; font-size: 11px; }
  header { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 3px solid #2563EB; padding-bottom: 12px; margin-bottom: 14px; }
  header img { height: 28px; }
  h1 { font-size: 22px; margin: 6px 0 0; font-weight: 800; letter-spacing: -0.02em; }
  .meta { text-align: right; color: #46506A; line-height: 1.6; }
  .filtres { margin: 0 0 12px; padding: 0; list-style: none; display: flex; flex-wrap: wrap; gap: 6px; }
  .filtres li { background: #E3ECFE; color: #1A4BC2; border-radius: 999px; padding: 3px 10px; font-weight: 600; }
  table { width: 100%; border-collapse: collapse; }
  thead th { background: #13203B; color: #fff; font-weight: 700; padding: 7px 8px; text-align: left; font-size: 10.5px; }
  tbody td { padding: 6px 8px; border-bottom: 1px solid #E1E7F3; vertical-align: top; }
  tbody tr:nth-child(even) td { background: #F4F7FE; }
  td, th { font-variant-numeric: tabular-nums; }
  .totaux { margin-top: 14px; display: flex; gap: 18px; justify-content: flex-end; font-weight: 700; font-size: 12px; }
  footer { margin-top: 18px; color: #667089; font-size: 10px; }
  @media print { body { padding: 0; } .actions { display: none; } thead { display: table-header-group; } tr { break-inside: avoid; } }
  .actions { position: fixed; top: 16px; right: 16px; }
  .actions button { font: 700 13px Figtree, sans-serif; background: #2563EB; color: #fff; border: 0; border-radius: 10px; padding: 10px 16px; cursor: pointer; }
</style></head><body>
<div class="actions"><button onclick="window.print()">Imprimer / enregistrer en PDF</button></div>
<header>
  <div><img src="${logo}" alt="Zemy"><h1>${html(title)}</h1></div>
  <div class="meta">Rapport généré le ${html(genereLe)}<br><strong>${rows.length}</strong> ligne${rows.length > 1 ? 's' : ''}</div>
</header>
${filters.length ? `<ul class="filtres">${filters.map((f) => `<li>${html(f)}</li>`).join('')}</ul>` : ''}
<table>
  <thead><tr>${cols.map((c) => `<th style="text-align:${alignement(c)}">${html(c.label)}</th>`).join('')}</tr></thead>
  <tbody>${rows.map((row) => `<tr>${cols.map((c) => `<td style="text-align:${alignement(c)}">${html(texteCellule(c, row))}</td>`).join('')}</tr>`).join('')}</tbody>
</table>
${totals.length ? `<div class="totaux">${totals.map((t) => `<span>${html(t)}</span>`).join('')}</div>` : ''}
<footer>Zemy – document interne, contient des données personnelles : ne pas diffuser.</footer>
<script>document.fonts && document.fonts.ready.then(function () { setTimeout(function () { window.print() }, 300) })</script>
</body></html>`)
  fenetre.document.close()
  return true
}

// --- Formats communs pour les colonnes et les exports ---

const fr = new Intl.NumberFormat('fr-FR')

export const formatNumber = (v: unknown) => (v === null || v === undefined || v === '' ? '' : fr.format(Number(v) || 0))
export const formatFcfa = (v: unknown) => (v === null || v === undefined || v === '' ? '' : `${fr.format(Math.round(Number(v) || 0))} FCFA`)

export function formatDate(v: unknown, withTime = false): string {
  if (!v) return ''
  const d = new Date(v as any)
  if (Number.isNaN(d.getTime())) return String(v)
  return withTime
    ? d.toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
    : d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' })
}

/** Date + heure locales d'un trajet (« 2026-11-30 », « 07:30:00 ») → Date. */
export function rideDate(date?: string | null, time?: string | null): Date | null {
  if (!date) return null
  const d = new Date(`${date}T${(time || '00:00').slice(0, 5)}`)
  return Number.isNaN(d.getTime()) ? null : d
}

/** Libellé de la période choisie, pour les rapports. */
export function periodLabel(from: string, to: string, what = 'Période'): string | null {
  if (!from && !to) return null
  if (from && to) return `${what} : du ${formatDate(from, true)} au ${formatDate(to, true)}`
  if (from) return `${what} : depuis le ${formatDate(from, true)}`
  return `${what} : jusqu'au ${formatDate(to, true)}`
}
