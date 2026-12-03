<!--
==========================================================
Fichier :
index.vue

Description :
Composant / Vue de l'application Dashboard Zemy.

Projet :
Zemy
==========================================================
-->
<template>
  <div>
    <!-- Toast Notification -->
    <ToastNotification
      :show="toast.show"
      :type="toast.type"
      :title="toast.title"
      :message="toast.message"
      @close="toast.show = false"
    />

    <!-- Modal de suppression -->
    <AlertModal
      :show="deleteModal.show"
      type="danger"
      title="Supprimer cette réservation ?"
      :message="`Vous allez supprimer la réservation de ${deleteModal.booking?.passenger_details?.full_name || deleteModal.booking?.passenger_details?.phone}.`"
      confirm-text="Oui, supprimer"
      cancel-text="Annuler"
      :show-cancel="true"
      @close="deleteModal.show = false"
      @confirm="confirmDelete"
    />

    <!-- Form Modal (Ajouter / Modifier) -->
    <div v-if="formModal.show" class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
      <div class="bg-card w-full max-w-md rounded-2xl shadow-xl overflow-hidden" @click.stop>
        <div class="px-6 py-4 border-b border-border flex justify-between items-center">
          <h3 class="text-lg font-bold text-text">{{ formModal.isEdit ? 'Modifier la réservation' : 'Ajouter une réservation' }}</h3>
          <button @click="formModal.show = false" class="text-textMuted hover:text-text">
            <Icon name="ph:x" class="w-5 h-5" />
          </button>
        </div>
        <form @submit.prevent="saveBooking" class="p-6 space-y-4">
          <div>
            <label class="block text-sm font-medium text-text mb-1">Passager</label>
            <select v-model="formData.passenger" required class="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary/20" :disabled="formModal.isEdit">
              <option value="" disabled>Sélectionner un passager</option>
              <option v-for="u in users" :key="u.id" :value="u.id">
                {{ u.full_name || u.phone }}
              </option>
            </select>
          </div>
          <div>
            <label class="block text-sm font-medium text-text mb-1">Trajet</label>
            <select v-model="formData.ride" required class="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary/20" :disabled="formModal.isEdit">
              <option value="" disabled>Sélectionner un trajet</option>
              <option v-for="r in rides" :key="r.id" :value="r.id">
                {{ lieuLisible(r.departure_location) }} -> {{ lieuLisible(r.arrival_location) }} ({{ r.departure_date }})
              </option>
            </select>
          </div>
          <div>
            <label class="block text-sm font-medium text-text mb-1">Places réservées</label>
            <input v-model="formData.seats_booked" type="number" min="1" required class="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary/20">
          </div>
          <div>
            <label class="block text-sm font-medium text-text mb-1">Statut</label>
            <select v-model="formData.status" required class="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary/20">
              <option value="pending">En attente</option>
              <option value="confirmed">Confirmée</option>
              <option value="cancelled">Annulée</option>
              <option value="completed">Terminée</option>
            </select>
          </div>
          <div class="pt-4 flex justify-end space-x-3">
            <button type="button" @click="formModal.show = false" class="px-4 py-2 border border-border rounded-lg hover:bg-background">Annuler</button>
            <button type="submit" class="px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-dark" :disabled="saving">
              <span v-if="saving">Enregistrement...</span>
              <span v-else>Enregistrer</span>
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- En-tête -->
    <div class="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 mb-5">
      <div>
        <h1 class="text-2xl sm:text-3xl text-text">Réservations</h1>
        <p class="text-sm text-textMuted mt-0.5">
          {{ bookings.length.toLocaleString('fr-FR') }} réservation{{ bookings.length > 1 ? 's' : '' }}
          <template v-if="!pending && counts.todo"> · {{ counts.todo }} en attente</template>
        </p>
      </div>
      <button class="btn-primary self-start sm:self-auto" @click="openCreateModal">
        <Icon name="ph:plus-bold" class="w-4 h-4" /> Ajouter une réservation
      </button>
    </div>

    <div class="bg-card rounded-card shadow-card overflow-hidden">
      <TableToolbar
        :table="table"
        search-placeholder="Ville, passager, conducteur, téléphone…"
        period-label="Date de réservation"
        :loading="pending"
        @export="exporter"
        @refresh="fetchData"
      >
        <template #filters>
          <select v-model="statusFilter" class="filter-select" :class="{ 'is-active': statusFilter !== 'all' }" aria-label="Statut">
            <option value="all">Tous les statuts</option>
            <option v-for="g in GROUPES" :key="g.key" :value="g.key">{{ g.label }} ({{ counts[g.key] }})</option>
          </select>
          <select v-model="paymentFilter" class="filter-select" :class="{ 'is-active': paymentFilter !== 'all' }" aria-label="Paiement">
            <option value="all">Tous les paiements</option>
            <option v-for="(p, key) in PAIEMENTS" :key="key" :value="key">{{ p.label }}</option>
          </select>
        </template>
      </TableToolbar>

      <TableGrid
        :table="table"
        :loading="pending"
        :row-label="label"
        empty-title="Aucune réservation"
        empty-text="Les réservations des passagers apparaîtront ici."
        empty-icon="ph:ticket"
        @row-click="openDetail"
      >
        <template #cell-route="{ row }">
          <p class="font-semibold text-text truncate max-w-[240px]">{{ trajet(row) }}</p>
          <p class="text-xs text-textMuted whitespace-nowrap">Départ {{ formatDate(row.ride_details?.departure_date) }} à {{ row.ride_details?.departure_time?.slice(0, 5) }}</p>
        </template>
        <template #cell-passenger="{ row }">
          <p class="font-medium text-text truncate max-w-[180px]">{{ row.passenger_details?.full_name || 'Sans nom' }}</p>
          <p class="text-xs text-textMuted">{{ row.passenger_details?.phone }}</p>
        </template>
        <template #cell-amount="{ row }">
          <span class="font-bold text-text tabular-nums whitespace-nowrap">{{ formatFcfa(montant(row)) }}</span>
          <p class="text-xs text-textMuted">{{ row.seats_booked }} place{{ row.seats_booked > 1 ? 's' : '' }}</p>
        </template>
        <template #cell-status="{ row }">
          <TableBadge :tone="statut(row).tone">{{ statut(row).label }}</TableBadge>
        </template>
        <template #cell-payment="{ row }">
          <TableBadge :tone="paiement(row).tone">{{ paiement(row).label }}</TableBadge>
        </template>
        <template #cell-created="{ row }">
          <p class="text-text whitespace-nowrap">{{ formatDate(row.created_at) }}</p>
          <p class="text-xs text-textMuted">{{ new Date(row.created_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) }}</p>
        </template>
        <template #actions="{ row }">
          <button class="row-action" title="Voir le détail" @click="openDetail(row)"><Icon name="ph:eye" class="w-5 h-5" /></button>
          <button class="row-action" title="Modifier" @click="openEditModal(row)"><Icon name="ph:pencil-simple" class="w-5 h-5" /></button>
          <button class="row-action row-action-danger" title="Supprimer" @click="openDeleteModal(row)"><Icon name="ph:trash" class="w-5 h-5" /></button>
        </template>
      </TableGrid>

      <TablePagination :table="table" />
    </div>
    <div class="h-20"></div>

    <TableBulkBar :table="table" @export="exporter">
      <button class="bulk-btn bulk-btn-danger" @click="bulkDelete = true"><Icon name="ph:trash" class="w-4 h-4" /> Supprimer</button>
    </TableBulkBar>

    <TableBulkModal
      :show="bulkDelete"
      title="Supprimer les réservations sélectionnées ?"
      description="Seules les réservations jamais payées et non confirmées peuvent être supprimées. Les autres sont conservées pour la comptabilité : annulez-les plutôt."
      confirm-label="Supprimer"
      tone="danger"
      icon="ph:trash"
      require-text="SUPPRIMER"
      :rows="table.selectedRows.value"
      :item-label="label"
      :skip="raisonProtection"
      :action="(b) => fetchApi(`/bookings/${b.id}/`, { method: 'DELETE' })"
      @close="bulkDelete = false"
      @done="onBulkDeleted"
    />

    <TableDrawer
      :show="!!detail"
      :title="detail ? trajet(detail) : ''"
      :subtitle="detail ? `Réservée le ${formatDate(detail.created_at, true)}` : ''"
      icon="ph:ticket-fill"
      :badges="detail ? [{ label: statut(detail).label, tone: statut(detail).tone }, { label: paiement(detail).label, tone: paiement(detail).tone }] : []"
      :sections="detailSections"
      @close="detail = null"
    >
      <template #actions>
        <button class="btn-secondary" @click="openEditModal(detail); detail = null"><Icon name="ph:pencil-simple" class="w-4 h-4" /> Modifier</button>
        <button class="btn-danger" @click="openDeleteModal(detail); detail = null"><Icon name="ph:trash" class="w-4 h-4" /> Supprimer</button>
      </template>
    </TableDrawer>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted } from 'vue'
import { useDataTable, type Column, type DrawerSection } from '~/composables/useDataTable'
import { useTableExport } from '~/composables/useTableExport'
import { formatDate, formatFcfa, formatNumber, rideDate } from '~/utils/tableExport'

const { fetchApi } = useApi()
const { fetchAll } = useFetchAll()

const bookings = ref<any[]>([])
const users = ref<any[]>([])
const rides = ref<any[]>([])
const pending = ref(true)
const saving = ref(false)
const statusFilter = ref('all')
const paymentFilter = ref('all')
const bulkDelete = ref(false)
const detail = ref<any | null>(null)

const toast = reactive({ show: false, type: 'success' as any, title: '', message: '' })
const deleteModal = reactive({ show: false, booking: null as any })
const formModal = reactive({ show: false, isEdit: false, bookingId: null as any })
const formData = reactive({ passenger: '', ride: '', seats_booked: 1, status: 'pending' })

function showToast(type: string, title: string, msg = '') {
  toast.type = type; toast.title = title; toast.message = msg; toast.show = true
}

// --- Présentation ---
const ville = (lieu?: string) => (lieuLisible(lieu) || '—').replace(/,\s*Bénin$/i, '')
const trajet = (b: any) => `${ville(b.departure_location || b.ride_details?.departure_location)} → ${ville(b.arrival_location || b.ride_details?.arrival_location)}`
const label = (b: any) => `${trajet(b)} (${b.passenger_details?.full_name || b.passenger_details?.phone || 'passager'})`
const montant = (b: any) => Number(b.pricing_breakdown?.total_to_pay ?? b.portion_price ?? 0) || 0

const STATUTS: Record<string, { label: string; tone: any; groupe: string }> = {
  pending: { label: 'En attente', tone: 'warning', groupe: 'todo' },
  pending_driver: { label: 'Attend le conducteur', tone: 'warning', groupe: 'todo' },
  pending_passenger: { label: 'Attend le passager', tone: 'warning', groupe: 'todo' },
  pending_payment: { label: 'À payer', tone: 'warning', groupe: 'todo' },
  payment_processing: { label: 'Paiement en cours', tone: 'info', groupe: 'todo' },
  confirmed: { label: 'Confirmée', tone: 'success', groupe: 'confirmed' },
  started: { label: 'En route', tone: 'info', groupe: 'confirmed' },
  completed: { label: 'Terminée', tone: 'neutral', groupe: 'completed' },
  cancelled: { label: 'Annulée', tone: 'danger', groupe: 'closed' },
  expired: { label: 'Expirée', tone: 'neutral', groupe: 'closed' },
  payment_failed: { label: 'Paiement échoué', tone: 'danger', groupe: 'closed' },
  payment_refunded: { label: 'Remboursée', tone: 'neutral', groupe: 'closed' },
}
const GROUPES = [
  { key: 'todo', label: 'En attente' },
  { key: 'confirmed', label: 'Confirmées' },
  { key: 'completed', label: 'Terminées' },
  { key: 'closed', label: 'Annulées ou expirées' },
]
const PAIEMENTS: Record<string, { label: string; tone: any }> = {
  pending: { label: 'Non payée', tone: 'neutral' },
  escrow: { label: 'Payée (retenue)', tone: 'info' },
  paid: { label: 'Versée au conducteur', tone: 'success' },
  refunded: { label: 'Remboursée', tone: 'warning' },
}
const statut = (b: any) => STATUTS[b.status] || { label: b.status, tone: 'neutral', groupe: 'closed' }
const paiement = (b: any) => PAIEMENTS[b.payment_status] || { label: b.payment_status || '—', tone: 'neutral' }

const counts = computed(() => {
  const c: Record<string, number> = { todo: 0, confirmed: 0, completed: 0, closed: 0 }
  bookings.value.forEach((b) => { c[statut(b).groupe]++ })
  return c
})

/** Même règle que le serveur : une réservation payée ou confirmée est conservée. */
function raisonProtection(b: any): string | null {
  if (['escrow', 'paid', 'refunded'].includes(b.payment_status)) return 'payée, conservée pour la comptabilité'
  if (['confirmed', 'started', 'completed'].includes(b.status)) return 'confirmée ou réalisée : annulez-la plutôt'
  return null
}

// --- Tableau ---
const columns: Column[] = [
  { key: 'route', label: 'Trajet', sortable: true, value: trajet },
  { key: 'departure', label: 'Départ', exportOnly: true, value: (b) => `${formatDate(b.ride_details?.departure_date)} ${b.ride_details?.departure_time?.slice(0, 5) || ''}` },
  { key: 'passenger', label: 'Passager', sortable: true, value: (b) => b.passenger_details?.full_name || b.passenger_details?.phone },
  { key: 'passenger_phone', label: 'Téléphone passager', exportOnly: true, value: (b) => b.passenger_details?.phone },
  { key: 'seats', label: 'Places', exportOnly: true, numeric: true, value: (b) => b.seats_booked },
  { key: 'amount', label: 'Montant (FCFA)', sortable: true, align: 'right', numeric: true, value: montant, exportValue: (b) => formatNumber(montant(b)) },
  { key: 'status', label: 'Statut', sortable: true, value: (b) => statut(b).label },
  { key: 'payment', label: 'Paiement', sortable: true, value: (b) => paiement(b).label },
  { key: 'created', label: 'Réservée le', sortable: true, value: (b) => b.created_at, exportValue: (b) => formatDate(b.created_at, true) },
  { key: 'driver', label: 'Conducteur', exportOnly: true, value: (b) => b.ride_details?.driver_details?.full_name },
  { key: 'commission', label: 'Commission Zemy (FCFA)', exportOnly: true, numeric: true, value: (b) => Number(b.pricing_breakdown?.zemy_amount ?? 0), exportValue: (b) => formatNumber(b.pricing_breakdown?.zemy_amount) },
  { key: 'driver_amount', label: 'Part conducteur (FCFA)', exportOnly: true, numeric: true, value: (b) => Number(b.pricing_breakdown?.driver_amount ?? 0), exportValue: (b) => formatNumber(b.pricing_breakdown?.driver_amount) },
  { key: 'id', label: 'Identifiant', exportOnly: true },
]

const table = useDataTable({
  rows: bookings,
  columns,
  searchText: (b) => [b.departure_location, b.arrival_location, b.ride_details?.departure_location, b.ride_details?.arrival_location, b.passenger_details?.full_name, b.passenger_details?.phone, b.ride_details?.driver_details?.full_name, b.id],
  dateOf: (b) => b.created_at,
  filter: computed(() => (b: any) =>
    (statusFilter.value === 'all' || statut(b).groupe === statusFilter.value)
    && (paymentFilter.value === 'all' || b.payment_status === paymentFilter.value)),
  defaultSort: { key: 'created', dir: 'desc' },
})

const exporter = useTableExport({
  title: 'Réservations',
  table,
  periodName: 'Réservation',
  filters: () => [
    statusFilter.value !== 'all' && `Statut : ${GROUPES.find((g) => g.key === statusFilter.value)?.label}`,
    paymentFilter.value !== 'all' && `Paiement : ${PAIEMENTS[paymentFilter.value]?.label}`,
  ],
  totals: (rows) => [
    `${rows.length} réservation${rows.length > 1 ? 's' : ''}`,
    `Montant total : ${formatFcfa(rows.reduce((n, b) => n + montant(b), 0))}`,
    `Commissions : ${formatFcfa(rows.reduce((n, b) => n + (Number(b.pricing_breakdown?.zemy_amount) || 0), 0))}`,
  ],
  onBlocked: () => showToast('warning', 'Rapport bloqué', 'Autorisez les fenêtres pop-up pour ce site, puis réessayez.'),
})

const detailSections = computed<DrawerSection[]>(() => {
  const b = detail.value
  if (!b) return []
  const r = b.ride_details || {}
  const pb = b.pricing_breakdown || {}
  const sections: DrawerSection[] = [
    { title: 'Trajet', items: [
      { label: 'Départ', value: lieuLisible(b.departure_location || r.departure_location) },
      { label: 'Arrivée', value: lieuLisible(b.arrival_location || r.arrival_location) },
      { label: 'Date', value: r.departure_date ? `${formatDate(r.departure_date)} à ${r.departure_time?.slice(0, 5)}` : null },
      { label: 'Conducteur', value: r.driver_details?.full_name || r.driver_details?.phone },
      { label: 'Véhicule', value: r.vehicle_details ? `${r.vehicle_details.brand_model} (${r.vehicle_details.license_plate})` : null },
    ] },
    { title: 'Passager', items: [
      { label: 'Nom', value: b.passenger_details?.full_name || '' },
      { label: 'Téléphone', value: b.passenger_details?.phone },
      { label: 'Places', value: b.seats_booked },
      { label: 'Accompagnants', value: Array.isArray(b.accompagnants) && b.accompagnants.length
        ? b.accompagnants.map((p: any) => `${p.nom}${p.enfant ? ' (enfant)' : ''}`).join(', ')
        : null },
    ] },
    { title: 'Montants', items: [
      { label: 'Prix conducteur / place', value: pb.driver_price != null ? formatFcfa(pb.driver_price) : null },
      { label: 'Commission Zemy', value: pb.zemy_amount != null ? formatFcfa(pb.zemy_amount) : null },
      { label: 'Part du conducteur', value: pb.driver_amount != null ? formatFcfa(pb.driver_amount) : null },
      { label: 'Total payé par le passager', value: formatFcfa(montant(b)), strong: true },
      { label: 'Paiement', value: paiement(b).label, tone: paiement(b).tone },
      { label: 'Référence de paiement', value: b.transaction_id, mono: true },
    ] },
  ]
  if (b.passenger_proposed_price || b.driver_counter_price) {
    sections.push({ title: 'Négociation', items: [
      { label: 'Proposé par le passager', value: b.passenger_proposed_price ? formatFcfa(b.passenger_proposed_price) : null },
      { label: 'Contre-offre du conducteur', value: b.driver_counter_price ? formatFcfa(b.driver_counter_price) : null },
      { label: 'Message', value: b.negotiation_message },
    ] })
  }
  if (b.pickup_location_extra || b.dropoff_location_extra) {
    sections.push({ title: 'Prise en charge', items: [
      { label: 'Point de prise en charge', value: b.pickup_location_extra },
      { label: 'Supplément', value: b.pickup_surcharge ? formatFcfa(b.pickup_surcharge) : null },
      { label: 'Point de dépose', value: b.dropoff_location_extra },
      { label: 'Supplément dépose', value: b.dropoff_surcharge ? formatFcfa(b.dropoff_surcharge) : null },
    ] })
  }
  sections.push({ title: 'Référence', items: [
    { label: 'Réservée le', value: formatDate(b.created_at, true) },
    { label: 'Identifiant', value: b.id, mono: true },
  ] })
  return sections
})

function openDetail(b: any) {
  detail.value = b
}

function onBulkDeleted({ succeeded, failed }: { succeeded: any[]; failed: any[] }) {
  table.removeRows(succeeded.map((b) => b.id))
  if (succeeded.length) {
    const n = succeeded.length
    showToast(failed.length ? 'warning' : 'success', `${n} réservation${n > 1 ? 's' : ''} supprimée${n > 1 ? 's' : ''}`, failed.length ? `${failed.length} refusée${failed.length > 1 ? 's' : ''} : voir le détail.` : '')
  }
}

// --- Données ---
async function fetchData() {
  pending.value = true
  try {
    const [b, u, r] = await Promise.all([fetchAll('/bookings/'), fetchAll('/users/'), fetchAll('/rides/')])
    bookings.value = b
    users.value = u
    rides.value = r
  } catch {
    showToast('error', 'Erreur', 'Impossible de charger les données.')
  } finally {
    pending.value = false
  }
}

function openCreateModal() {
  formModal.isEdit = false
  formModal.bookingId = null
  formData.passenger = ''
  formData.ride = ''
  formData.seats_booked = 1
  formData.status = 'pending'
  formModal.show = true
}

function openEditModal(b: any) {
  formModal.isEdit = true
  formModal.bookingId = b.id
  formData.passenger = b.passenger
  formData.ride = b.ride
  formData.seats_booked = b.seats_booked
  formData.status = b.status
  formModal.show = true
}

function openDeleteModal(b: any) {
  deleteModal.booking = b
  deleteModal.show = true
}

async function saveBooking() {
  saving.value = true
  try {
    const payload = { ...formData }
    if (formModal.isEdit) {
      await fetchApi(`/bookings/${formModal.bookingId}/`, { method: 'PUT', body: payload })
      showToast('success', 'Réservation modifiée')
    } else {
      await fetchApi(`/bookings/`, { method: 'POST', body: payload })
      showToast('success', 'Réservation ajoutée')
    }
    // Rechargement : les détails imbriqués (trajet, passager) viennent du serveur
    fetchData()
    formModal.show = false
  } catch (e: any) {
    showToast('error', 'Erreur', e?.data?.error || e.message || 'Vérifiez les informations saisies.')
  } finally {
    saving.value = false
  }
}

async function confirmDelete() {
  const b = deleteModal.booking
  deleteModal.show = false
  try {
    await fetchApi(`/bookings/${b.id}/`, { method: 'DELETE' })
    table.removeRows([b.id])
    showToast('success', 'Réservation supprimée')
  } catch (e: any) {
    showToast('error', 'Suppression refusée', e?.data?.error || 'Impossible de supprimer cette réservation.')
  }
}

onMounted(fetchData)
</script>
