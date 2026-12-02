<!--
==========================================================
Fichier :
index.vue (paiements)

Description :
Paiements Mobile Money reçus (FeexPay) : liste complète, recherche
(référence, nom, téléphone), statut, service (trajet ou colis), période,
tri, sélection, rapport Excel / PDF du tableau et export comptable du
serveur (.xlsx / .pdf). Consultation seulement : aucune action groupée
sur des paiements.

Projet :
Zemy
==========================================================
-->
<template>
  <div>
    <ToastNotification
      :show="toast.show"
      :type="toast.type"
      :title="toast.title"
      :message="toast.message"
      @close="toast.show = false"
    />

    <div class="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 mb-5">
      <div>
        <h1 class="text-2xl sm:text-3xl text-text">Paiements</h1>
        <p class="text-sm text-textMuted mt-0.5">{{ payments.length.toLocaleString('fr-FR') }} paiement{{ payments.length > 1 ? 's' : '' }} enregistré{{ payments.length > 1 ? 's' : '' }}</p>
      </div>
      <div class="flex gap-2 self-start sm:self-auto">
        <button class="btn-secondary" title="Export comptable généré par le serveur" @click="downloadBlob('/payments/export-excel/', 'paiements_zemy.xlsx')">
          <Icon name="ph:file-xls" class="w-4 h-4" /> Export comptable
        </button>
      </div>
    </div>

    <!-- Chiffres de la sélection affichée -->
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
      <div v-for="s in statCards" :key="s.label" class="bg-card rounded-card shadow-card p-4">
        <p class="text-xs font-semibold text-textMuted">{{ s.label }}</p>
        <p class="text-xl font-display tabular-nums mt-1" :class="s.class">{{ s.value }}</p>
      </div>
    </div>

    <div class="bg-card rounded-card shadow-card overflow-hidden">
      <TableToolbar
        :table="table"
        search-placeholder="Référence, nom, téléphone…"
        period-label="Date du paiement"
        :loading="pending"
        @export="exporter"
        @refresh="fetchData"
      >
        <template #filters>
          <select v-model="statusFilter" class="filter-select" :class="{ 'is-active': statusFilter !== 'all' }" aria-label="Statut">
            <option value="all">Tous les statuts</option>
            <option v-for="(s, key) in STATUTS" :key="key" :value="key">{{ s.label }}</option>
          </select>
          <select v-model="serviceFilter" class="filter-select" :class="{ 'is-active': serviceFilter !== 'all' }" aria-label="Service">
            <option value="all">Trajets et colis</option>
            <option value="ride">Trajets</option>
            <option value="parcel">Colis</option>
          </select>
        </template>
      </TableToolbar>

      <TableGrid
        :table="table"
        :loading="pending"
        :row-label="(p) => p.transaction_id"
        empty-title="Aucun paiement"
        empty-text="Les paiements Mobile Money apparaîtront ici."
        empty-icon="ph:credit-card"
        @row-click="(p) => (detail = p)"
      >
        <template #cell-reference="{ row }">
          <span class="font-mono text-xs text-text">{{ row.transaction_id }}</span>
        </template>
        <template #cell-date="{ row }">
          <p class="text-text whitespace-nowrap">{{ formatDate(row.created_at) }}</p>
          <p class="text-xs text-textMuted">{{ heure(row.created_at) }}</p>
        </template>
        <template #cell-user="{ row }">
          <p class="font-medium text-text truncate max-w-[180px]">{{ row.user_details?.full_name || 'Sans nom' }}</p>
          <p class="text-xs text-textMuted">{{ row.user_details?.phone }}</p>
        </template>
        <template #cell-service="{ row }">
          <span class="inline-flex items-center gap-1.5 text-sm font-medium" :class="row.parcel ? 'text-secondary' : 'text-primary'">
            <Icon :name="row.parcel ? 'ph:package' : 'ph:car-profile'" class="w-4 h-4" />
            {{ service(row) }}
          </span>
        </template>
        <template #cell-amount="{ row }">
          <span class="font-bold text-text tabular-nums whitespace-nowrap">{{ formatFcfa(row.amount) }}</span>
        </template>
        <template #cell-status="{ row }">
          <TableBadge :tone="statut(row).tone">{{ statut(row).label }}</TableBadge>
        </template>
      </TableGrid>

      <TablePagination :table="table" />
    </div>
    <div class="h-20"></div>

    <TableBulkBar :table="table" @export="exporter" />

    <TableDrawer
      :show="!!detail"
      :title="detail ? formatFcfa(detail.amount) : ''"
      :subtitle="detail ? `${service(detail)} · ${formatDate(detail.created_at, true)}` : ''"
      icon="ph:credit-card-fill"
      :badges="detail ? [{ label: statut(detail).label, tone: statut(detail).tone }] : []"
      :sections="detailSections"
      @close="detail = null"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted } from 'vue'
import { useDataTable, type Column, type DrawerSection } from '~/composables/useDataTable'
import { useTableExport } from '~/composables/useTableExport'
import { formatDate, formatFcfa, formatNumber } from '~/utils/tableExport'

const { fetchApi } = useApi()
const { fetchAll } = useFetchAll()

const payments = ref<any[]>([])
const pending = ref(true)
const statusFilter = ref('all')
const serviceFilter = ref('all')
const detail = ref<any | null>(null)
const toast = reactive({ show: false, type: 'success' as any, title: '', message: '' })

function showToast(type: string, title: string, msg = '') {
  toast.type = type; toast.title = title; toast.message = msg; toast.show = true
}

const STATUTS: Record<string, { label: string; tone: any }> = {
  SUCCESS: { label: 'Réussi', tone: 'success' },
  PENDING: { label: 'En attente', tone: 'warning' },
  FAILED: { label: 'Échoué', tone: 'danger' },
  CANCELLED: { label: 'Annulé', tone: 'neutral' },
  REFUNDED: { label: 'Remboursé', tone: 'info' },
}
const statut = (p: any) => STATUTS[p.status] || { label: p.status, tone: 'neutral' }
const service = (p: any) => (p.parcel ? 'Colis' : p.booking ? 'Trajet' : 'Autre')
const heure = (d: string) => (d ? new Date(d).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : '')

const columns: Column[] = [
  { key: 'reference', label: 'Référence', sortable: true, value: (p) => p.transaction_id },
  { key: 'date', label: 'Date', sortable: true, value: (p) => p.created_at, exportValue: (p) => formatDate(p.created_at, true) },
  { key: 'user', label: 'Payé par', sortable: true, value: (p) => p.user_details?.full_name || p.user_details?.phone },
  { key: 'phone', label: 'Téléphone', exportOnly: true, value: (p) => p.user_details?.phone },
  { key: 'service', label: 'Service', sortable: true, value: service },
  { key: 'amount', label: 'Montant (FCFA)', sortable: true, align: 'right', numeric: true, value: (p) => Number(p.amount) || 0, exportValue: (p) => formatNumber(p.amount) },
  { key: 'status', label: 'Statut', sortable: true, value: (p) => statut(p).label },
  { key: 'provider', label: 'Prestataire', exportOnly: true, value: (p) => p.provider },
]

const table = useDataTable({
  rows: payments,
  columns,
  searchText: (p) => [p.transaction_id, p.user_details?.full_name, p.user_details?.phone, p.user_details?.email],
  dateOf: (p) => p.created_at,
  filter: computed(() => (p: any) =>
    (statusFilter.value === 'all' || p.status === statusFilter.value)
    && (serviceFilter.value === 'all' || (serviceFilter.value === 'parcel' ? !!p.parcel : !!p.booking))),
  defaultSort: { key: 'date', dir: 'desc' },
})

const reussis = (rows: any[]) => rows.filter((p) => p.status === 'SUCCESS')
const somme = (rows: any[]) => rows.reduce((n, p) => n + (Number(p.amount) || 0), 0)

const statCards = computed(() => {
  const rows = table.filtered.value
  return [
    { label: 'Encaissé (paiements réussis)', value: formatFcfa(somme(reussis(rows))), class: 'text-success' },
    { label: 'Paiements réussis', value: reussis(rows).length.toLocaleString('fr-FR'), class: 'text-text' },
    { label: 'En attente', value: rows.filter((p) => p.status === 'PENDING').length.toLocaleString('fr-FR'), class: 'text-warning-dark' },
    { label: 'Échoués', value: rows.filter((p) => p.status === 'FAILED').length.toLocaleString('fr-FR'), class: 'text-error' },
  ]
})

const exporter = useTableExport({
  title: 'Paiements',
  table,
  periodName: 'Paiement',
  filters: () => [
    statusFilter.value !== 'all' && `Statut : ${STATUTS[statusFilter.value]?.label}`,
    serviceFilter.value !== 'all' && `Service : ${serviceFilter.value === 'parcel' ? 'colis' : 'trajets'}`,
  ],
  totals: (rows) => [`${rows.length} paiement${rows.length > 1 ? 's' : ''}`, `Encaissé : ${formatFcfa(somme(reussis(rows)))}`],
  onBlocked: () => showToast('warning', 'Rapport bloqué', 'Autorisez les fenêtres pop-up pour ce site, puis réessayez.'),
})

const detailSections = computed<DrawerSection[]>(() => {
  const p = detail.value
  if (!p) return []
  const b = p.booking_details
  return [
    { title: 'Paiement', items: [
      { label: 'Montant', value: formatFcfa(p.amount), strong: true },
      { label: 'Statut', value: statut(p).label, tone: statut(p).tone },
      { label: 'Référence', value: p.transaction_id, mono: true },
      { label: 'Prestataire', value: p.provider },
      { label: 'Date', value: formatDate(p.created_at, true) },
      { label: 'Dernière vérification', value: p.last_verification_at ? formatDate(p.last_verification_at, true) : null },
    ] },
    { title: 'Payé par', items: [
      { label: 'Nom', value: p.user_details?.full_name || '' },
      { label: 'Téléphone', value: p.user_details?.phone },
      { label: 'E-mail', value: p.user_details?.email || '' },
    ] },
    ...(b ? [{ title: 'Réservation', items: [
      { label: 'Trajet', value: `${lieuLisible(b.departure_location || b.ride_details?.departure_location)} → ${lieuLisible(b.arrival_location || b.ride_details?.arrival_location)}` },
      { label: 'Places', value: b.seats_booked },
      { label: 'Commission Zemy', value: b.pricing_breakdown?.zemy_amount != null ? formatFcfa(b.pricing_breakdown.zemy_amount) : null },
    ] }] : []),
  ]
})

async function fetchData() {
  pending.value = true
  try {
    payments.value = await fetchAll('/payments/')
  } catch {
    showToast('error', 'Erreur', 'Impossible de charger les paiements.')
  } finally {
    pending.value = false
  }
}

/** Export comptable généré par le serveur (tous les paiements). */
async function downloadBlob(endpoint: string, filename: string) {
  try {
    showToast('info', 'Export comptable', 'Génération en cours…')
    const blob = await fetchApi<Blob>(endpoint, { responseType: 'blob' })
    const objectUrl = window.URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = objectUrl
    link.download = filename
    link.click()
    setTimeout(() => window.URL.revokeObjectURL(objectUrl), 1000)
  } catch {
    showToast('error', 'Erreur', 'Impossible de générer l\'export.')
  }
}

onMounted(fetchData)
</script>
