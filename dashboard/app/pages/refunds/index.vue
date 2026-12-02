<!--
==========================================================
Fichier :
index.vue (remboursements)

Description :
Demandes de remboursement des passagers : recherche (passager, conducteur,
téléphone, référence, motif), statut, période de la demande, tri, sélection,
rapport Excel / PDF et fiche détaillée. Actions : rembourser (virement
Mobile Money FeexPay), refuser avec un motif envoyé au passager, relancer un
virement échoué, vérifier un virement en cours — une par une ou en groupe.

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
        <h1 class="text-2xl sm:text-3xl text-text">Remboursements</h1>
        <p class="text-sm text-textMuted mt-0.5">{{ sousTitre }}</p>
      </div>
    </div>

    <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
      <div v-for="s in statCards" :key="s.label" class="bg-card rounded-card shadow-card p-4">
        <p class="text-xs font-semibold text-textMuted">{{ s.label }}</p>
        <p class="text-xl font-display tabular-nums mt-1" :class="s.class">{{ s.value }}</p>
        <p class="text-xs text-textMuted mt-0.5">{{ s.detail }}</p>
      </div>
    </div>

    <div class="bg-card rounded-card shadow-card overflow-hidden">
      <TableToolbar
        :table="table"
        search-placeholder="Passager, conducteur, téléphone, référence…"
        period-label="Date de la demande"
        :loading="pending"
        @export="exporter"
        @refresh="fetchData"
      >
        <template #filters>
          <select v-model="statusFilter" class="filter-select" :class="{ 'is-active': statusFilter !== 'all' }" aria-label="Statut">
            <option value="all">Tous les statuts</option>
            <option v-for="(s, key) in STATUTS" :key="key" :value="key">{{ s.label }}</option>
          </select>
        </template>
      </TableToolbar>

      <TableGrid
        :table="table"
        :loading="pending"
        :row-label="label"
        empty-title="Aucune demande de remboursement"
        empty-text="Les demandes des passagers apparaîtront ici."
        empty-icon="ph:receipt"
        @row-click="(r) => (detail = r)"
      >
        <template #cell-date="{ row }">
          <p class="text-text whitespace-nowrap">{{ formatDate(row.created_at) }}</p>
          <p class="text-xs text-textMuted">{{ heure(row.created_at) }}</p>
        </template>
        <template #cell-passenger="{ row }">
          <p class="font-medium text-text truncate max-w-[180px]">{{ nom(row.passenger_details) }}</p>
          <p class="text-xs text-textMuted">{{ row.phone_number || row.passenger_details?.phone }}</p>
        </template>
        <template #cell-driver="{ row }">
          <p class="text-text truncate max-w-[160px]">{{ nom(row.driver_details) }}</p>
        </template>
        <template #cell-trip="{ row }">
          <p class="text-text truncate max-w-[200px]">{{ trajet(row) }}</p>
        </template>
        <template #cell-amount="{ row }">
          <span class="font-bold text-text tabular-nums whitespace-nowrap">{{ formatFcfa(row.amount) }}</span>
        </template>
        <template #cell-status="{ row }">
          <TableBadge :tone="statut(row).tone">{{ statut(row).label }}</TableBadge>
          <p v-if="row.status === 'failed' && row.failure_reason" class="text-xs text-error mt-1 max-w-[200px] truncate" :title="row.failure_reason">{{ row.failure_reason }}</p>
        </template>
        <template #actions="{ row }">
          <div class="flex justify-end gap-1">
            <button v-if="peutRembourser(row)" class="row-action row-action-success" :title="row.status === 'failed' ? 'Relancer le virement' : 'Rembourser'" @click="ouvrir('rembourser', [row])">
              <Icon :name="row.status === 'failed' ? 'ph:arrow-clockwise' : 'ph:check'" class="w-5 h-5" />
            </button>
            <button v-if="row.status === 'pending'" class="row-action row-action-danger" title="Refuser" @click="ouvrir('refuser', [row])">
              <Icon name="ph:x" class="w-5 h-5" />
            </button>
            <button v-if="row.status === 'processing' || row.status === 'approved'" class="row-action" title="Vérifier le virement auprès de FeexPay" @click="verifier(row)">
              <Icon name="ph:magnifying-glass" class="w-5 h-5" />
            </button>
          </div>
        </template>
      </TableGrid>

      <TablePagination :table="table" />
    </div>
    <div class="h-20"></div>

    <TableBulkBar :table="table" @export="exporter">
      <button class="bulk-btn" @click="ouvrir('rembourser', table.selectedRows.value)"><Icon name="ph:hand-coins" class="w-4 h-4" /> Rembourser</button>
      <button class="bulk-btn bulk-btn-danger" @click="ouvrir('refuser', table.selectedRows.value)"><Icon name="ph:x-circle" class="w-4 h-4" /> Refuser</button>
    </TableBulkBar>

    <TableBulkModal
      :show="action === 'rembourser'"
      :title="lignes.length > 1 ? 'Rembourser les demandes sélectionnées ?' : 'Rembourser cette demande ?'"
      description="Le montant est envoyé tout de suite sur le Mobile Money du passager (FeexPay). Une demande déjà remboursée, refusée ou en cours est ignorée."
      confirm-label="Rembourser"
      tone="warning"
      icon="ph:hand-coins"
      :require-text="lignes.length > 1 ? 'REMBOURSER' : ''"
      :rows="lignes"
      :item-label="label"
      :skip="(r) => (peutRembourser(r) ? null : `Statut « ${statut(r).label} » : rien à rembourser.`)"
      :action="(r) => fetchApi(`/refund-requests/${r.id}/approve/`, { method: 'POST' })"
      @close="action = null"
      @done="(res) => apresAction(res, 'remboursée', 'remboursées')"
    />

    <TableBulkModal
      :show="action === 'refuser'"
      :title="lignes.length > 1 ? 'Refuser les demandes sélectionnées ?' : 'Refuser cette demande ?'"
      description="Le passager reçoit une notification avec votre motif. Seules les demandes en attente peuvent être refusées."
      confirm-label="Refuser"
      tone="danger"
      icon="ph:x-circle"
      reason-label="Motif du refus (envoyé au passager)"
      reason-placeholder="Ex. : le trajet a bien eu lieu"
      :reason-required="true"
      :rows="lignes"
      :item-label="label"
      :skip="(r) => (r.status === 'pending' ? null : `Statut « ${statut(r).label} » : plus refusable.`)"
      :action="(r, motif) => fetchApi(`/refund-requests/${r.id}/reject/`, { method: 'POST', body: { motif } })"
      @close="action = null"
      @done="(res) => apresAction(res, 'refusée', 'refusées')"
    />

    <TableDrawer
      :show="!!detail"
      :title="detail ? formatFcfa(detail.amount) : ''"
      :subtitle="detail ? `Demande de ${nom(detail.passenger_details)} · ${formatDate(detail.created_at, true)}` : ''"
      icon="ph:receipt-fill"
      :badges="detail ? [{ label: statut(detail).label, tone: statut(detail).tone }] : []"
      :sections="detailSections"
      @close="detail = null"
    >
      <template v-if="detail" #actions>
        <button v-if="detail.status === 'processing' || detail.status === 'approved'" class="btn-secondary" @click="verifier(detail)">
          <Icon name="ph:magnifying-glass" class="w-4 h-4" /> Vérifier le virement
        </button>
        <button v-if="detail.status === 'pending'" class="btn-danger" @click="ouvrir('refuser', [detail]); detail = null">
          <Icon name="ph:x" class="w-4 h-4" /> Refuser
        </button>
        <button v-if="peutRembourser(detail)" class="btn-primary" @click="ouvrir('rembourser', [detail]); detail = null">
          <Icon name="ph:hand-coins" class="w-4 h-4" /> {{ detail.status === 'failed' ? 'Relancer le virement' : 'Rembourser' }}
        </button>
      </template>
    </TableDrawer>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted } from 'vue'
import { useDataTable, type Column, type DrawerSection } from '~/composables/useDataTable'
import { useTableExport } from '~/composables/useTableExport'
import { formatDate, formatFcfa, formatNumber } from '~/utils/tableExport'

useHead({ title: 'Remboursements' })

const { fetchApi } = useApi()
const { fetchAll } = useFetchAll()

const refunds = ref<any[]>([])
const pending = ref(true)
const statusFilter = ref('all')
const detail = ref<any | null>(null)
const action = ref<'rembourser' | 'refuser' | null>(null)
const lignes = ref<any[]>([])
const toast = reactive({ show: false, type: 'success' as any, title: '', message: '' })

function showToast(type: string, title: string, msg = '') {
  toast.type = type; toast.title = title; toast.message = msg; toast.show = true
}

const STATUTS: Record<string, { label: string; tone: any }> = {
  pending: { label: 'À traiter', tone: 'warning' },
  processing: { label: 'Virement en cours', tone: 'info' },
  approved: { label: 'Virement lancé', tone: 'info' },
  refunded: { label: 'Remboursé', tone: 'success' },
  failed: { label: 'Virement échoué', tone: 'danger' },
  rejected: { label: 'Refusé', tone: 'neutral' },
}
const OPERATEURS: Record<string, string> = { mtn: 'MTN MoMo', moov: 'Moov Money', celtiis: 'Celtiis Cash', other: 'Autre' }

const statut = (r: any) => STATUTS[r.status] || { label: r.status, tone: 'neutral' }
const nom = (u: any) => u?.full_name || u?.phone || '—'
const heure = (d: string) => (d ? new Date(d).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : '')
const trajet = (r: any) => {
  const b = r.booking_details
  const dep = b?.departure_location || b?.ride_details?.departure_location
  const arr = b?.arrival_location || b?.ride_details?.arrival_location
  return dep && arr ? `${dep.split(',')[0]} → ${arr.split(',')[0]}` : '—'
}
const label = (r: any) => `${nom(r.passenger_details)} · ${formatFcfa(r.amount)}`
const peutRembourser = (r: any) => r.status === 'pending' || r.status === 'failed'

const columns: Column[] = [
  { key: 'date', label: 'Demandée le', sortable: true, value: (r) => r.created_at, exportValue: (r) => formatDate(r.created_at, true) },
  { key: 'passenger', label: 'Passager', sortable: true, value: (r) => nom(r.passenger_details) },
  { key: 'phone', label: 'Mobile Money', exportOnly: true, value: (r) => `${OPERATEURS[r.operator] || r.operator || ''} ${r.phone_number || ''}`.trim() },
  { key: 'driver', label: 'Conducteur', sortable: true, value: (r) => nom(r.driver_details) },
  { key: 'trip', label: 'Trajet', sortable: true, value: trajet },
  { key: 'amount', label: 'Montant (FCFA)', sortable: true, align: 'right', numeric: true, value: (r) => Number(r.amount) || 0, exportValue: (r) => formatNumber(r.amount) },
  { key: 'status', label: 'Statut', sortable: true, value: (r) => statut(r).label },
  { key: 'reason', label: 'Motif du passager', exportOnly: true, value: (r) => r.reason },
  { key: 'reference', label: 'Référence', exportOnly: true, value: (r) => r.refund_reference || '' },
]

const table = useDataTable({
  rows: refunds,
  columns,
  searchText: (r) => [
    nom(r.passenger_details), r.passenger_details?.phone, r.phone_number, nom(r.driver_details),
    r.refund_reference, r.feexpay_reference, r.reason, trajet(r),
  ],
  dateOf: (r) => r.created_at,
  filter: computed(() => (r: any) => statusFilter.value === 'all' || r.status === statusFilter.value),
  defaultSort: { key: 'date', dir: 'desc' },
})

const somme = (rows: any[]) => rows.reduce((n, r) => n + (Number(r.amount) || 0), 0)
const parStatut = (rows: any[], ...s: string[]) => rows.filter((r) => s.includes(r.status))

const sousTitre = computed(() => {
  const n = refunds.value.length
  const aTraiter = parStatut(refunds.value, 'pending').length
  return `${n.toLocaleString('fr-FR')} demande${n > 1 ? 's' : ''}${aTraiter ? ` · ${aTraiter} à traiter` : ''}`
})

const statCards = computed(() => {
  const rows = table.filtered.value
  const carte = (label: string, liste: any[], classe: string) => ({
    label, value: formatFcfa(somme(liste)), detail: `${liste.length} demande${liste.length > 1 ? 's' : ''}`, class: classe,
  })
  return [
    carte('À traiter', parStatut(rows, 'pending'), 'text-warning-dark'),
    carte('Virements en cours', parStatut(rows, 'processing', 'approved'), 'text-primary'),
    carte('Remboursé', parStatut(rows, 'refunded'), 'text-success'),
    carte('Échoués', parStatut(rows, 'failed'), 'text-error'),
  ]
})

const exporter = useTableExport({
  title: 'Remboursements',
  table,
  periodName: 'Demande',
  filters: () => [statusFilter.value !== 'all' && `Statut : ${STATUTS[statusFilter.value]?.label}`],
  totals: (rows) => [`${rows.length} demande${rows.length > 1 ? 's' : ''}`, `Montant total : ${formatFcfa(somme(rows))}`],
  onBlocked: () => showToast('warning', 'Rapport bloqué', 'Autorisez les fenêtres pop-up pour ce site, puis réessayez.'),
})

const detailSections = computed<DrawerSection[]>(() => {
  const r = detail.value
  if (!r) return []
  return [
    { title: 'Demande', items: [
      { label: 'Montant', value: formatFcfa(r.amount), strong: true },
      { label: 'Statut', value: statut(r).label, tone: statut(r).tone },
      { label: 'Motif du passager', value: r.reason },
      { label: 'Demandée le', value: formatDate(r.created_at, true) },
      { label: 'Mode', value: r.payment_mode === 'manual' ? 'Manuel' : 'Automatique (FeexPay)' },
    ] },
    { title: 'Virement', items: [
      { label: 'Mobile Money', value: `${OPERATEURS[r.operator] || r.operator || ''} ${r.phone_number || ''}`.trim() || null },
      { label: 'Référence Zemy', value: r.refund_reference, mono: true },
      { label: 'Référence FeexPay', value: r.feexpay_reference, mono: true },
      { label: 'Lancé le', value: r.processed_at ? formatDate(r.processed_at, true) : null },
      { label: 'Remboursé le', value: r.refunded_at ? formatDate(r.refunded_at, true) : null },
      { label: 'Échec le', value: r.failed_at ? formatDate(r.failed_at, true) : null },
      { label: 'Raison de l\'échec', value: r.failure_reason, tone: r.failure_reason ? 'danger' : undefined },
      { label: 'Note de l\'équipe', value: r.admin_note },
    ] },
    { title: 'Passager', items: [
      { label: 'Nom', value: r.passenger_details?.full_name || '' },
      { label: 'Téléphone', value: r.passenger_details?.phone },
      { label: 'E-mail', value: r.passenger_details?.email || '' },
    ] },
    { title: 'Trajet', items: [
      { label: 'Itinéraire', value: trajet(r) },
      { label: 'Conducteur', value: nom(r.driver_details) },
      { label: 'Places', value: r.booking_details?.seats_booked },
    ] },
  ]
})

function ouvrir(type: 'rembourser' | 'refuser', rows: any[]) {
  lignes.value = [...rows]
  action.value = type
}

function apresAction({ succeeded, failed }: { succeeded: any[]; failed: any[] }, un: string, plusieurs: string) {
  if (succeeded.length) {
    const n = succeeded.length
    showToast(
      failed.length ? 'warning' : 'success',
      `${n} demande${n > 1 ? 's' : ''} ${n > 1 ? plusieurs : un}`,
      failed.length ? `${failed.length} non traitée${failed.length > 1 ? 's' : ''} : voir le détail.` : '',
    )
  }
  table.clearSelection()
  fetchData()
}

async function verifier(r: any) {
  try {
    const res: any = await fetchApi(`/refund-requests/${r.id}/check-status/`)
    const s = STATUTS[res?.status]?.label || res?.status
    showToast('info', 'Statut du virement', `FeexPay : ${res?.feexpay_status || 'inconnu'} · Demande : ${s}`)
    await fetchData()
    if (detail.value?.id === r.id) detail.value = refunds.value.find((x) => x.id === r.id) || null
  } catch (e: any) {
    showToast('error', 'Vérification impossible', e?.data?.error || 'FeexPay ne répond pas pour le moment.')
  }
}

async function fetchData() {
  pending.value = true
  try {
    refunds.value = await fetchAll('/refund-requests/')
  } catch {
    showToast('error', 'Erreur', 'Impossible de charger les demandes de remboursement.')
  } finally {
    pending.value = false
  }
}

onMounted(fetchData)
</script>
