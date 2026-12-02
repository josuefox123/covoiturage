<!--
==========================================================
Fichier :
index.vue (trajets)

Description :
Liste complète des trajets : recherche (villes, conducteur, plaque),
statut, période de départ (date et heure), tri par colonne, sélection,
suppression en groupe (les trajets réservés ou payés sont protégés),
rapport Excel / PDF et fiche détaillée au clic sur une ligne.

Projet :
Zemy
==========================================================
-->
<template>
  <div class="pb-24">
    <ToastNotification
      :show="toast.show"
      :type="toast.type"
      :title="toast.title"
      :message="toast.message"
      @close="toast.show = false"
    />

    <AlertModal
      :show="deleteModal.show"
      type="danger"
      title="Supprimer ce trajet ?"
      :message="`Vous allez supprimer le trajet ${lieuLisible(deleteModal.ride?.departure_location)} - ${lieuLisible(deleteModal.ride?.arrival_location)}.`"
      confirm-text="Oui, supprimer"
      cancel-text="Annuler"
      :show-cancel="true"
      @close="deleteModal.show = false"
      @confirm="confirmDelete"
    />

    <div v-if="formModal.show" class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
      <div class="bg-card w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl shadow-xl overflow-hidden my-auto" @click.stop>
        <div class="px-6 py-4 border-b border-border flex justify-between items-center bg-background">
          <h3 class="text-lg font-bold text-text">{{ formModal.isEdit ? 'Modifier le trajet' : 'Ajouter un trajet' }}</h3>
          <button @click="formModal.show = false" class="text-textMuted hover:text-text">
            <Icon name="ph:x" class="w-5 h-5" />
          </button>
        </div>
        <form @submit.prevent="saveRide" class="p-6">
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label class="block text-sm font-medium text-text mb-1">Conducteur</label>
              <select v-model="formData.driver" required class="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary/20" :disabled="formModal.isEdit">
                <option value="" disabled>Sélectionner</option>
                <option v-for="u in users" :key="u.id" :value="u.id">{{ u.full_name || u.phone }}</option>
              </select>
            </div>
            <div>
              <label class="block text-sm font-medium text-text mb-1">Véhicule</label>
              <select v-model="formData.vehicle" class="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary/20">
                <option value="">Aucun</option>
                <option v-for="v in vehicles" :key="v.id" :value="v.id">{{ v.brand_model }} - {{ v.license_plate }}</option>
              </select>
            </div>
            <div>
              <label class="block text-sm font-medium text-text mb-1">Départ</label>
              <input v-model="formData.departure_location" type="text" required class="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary/20">
            </div>
            <div>
              <label class="block text-sm font-medium text-text mb-1">Arrivée</label>
              <input v-model="formData.arrival_location" type="text" required class="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary/20">
            </div>
            <div>
              <label class="block text-sm font-medium text-text mb-1">Date</label>
              <input v-model="formData.departure_date" type="date" required class="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary/20">
            </div>
            <div>
              <label class="block text-sm font-medium text-text mb-1">Heure</label>
              <input v-model="formData.departure_time" type="time" required class="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary/20">
            </div>
            <div>
              <label class="block text-sm font-medium text-text mb-1">Prix (FCFA)</label>
              <input v-model="formData.price_per_seat" type="number" min="0" required class="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary/20">
            </div>
            <div>
              <label class="block text-sm font-medium text-text mb-1">Places totales</label>
              <input v-model="formData.total_seats" type="number" min="1" required class="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary/20">
            </div>
            <div>
              <label class="block text-sm font-medium text-text mb-1">Places dispo</label>
              <input v-model="formData.seats_available" type="number" min="0" required class="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary/20">
            </div>
            <div>
              <label class="block text-sm font-medium text-text mb-1">Statut</label>
              <select v-model="formData.status" required class="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary/20">
                <option value="active">Actif</option>
                <option value="completed">Terminé</option>
                <option value="cancelled">Annulé</option>
              </select>
            </div>
            <div class="md:col-span-2">
              <label class="block text-sm font-medium text-text mb-1">Description (optionnel)</label>
              <textarea v-model="formData.description" rows="3" placeholder="Ex: Voyage tranquille..." class="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary/20 focus:outline-none"></textarea>
            </div>
          </div>
          <div class="pt-6 flex justify-end space-x-3 border-t border-border mt-6">
            <button type="button" @click="formModal.show = false" class="px-4 py-2 border border-border rounded-lg hover:bg-background">Annuler</button>
            <button type="submit" class="px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-dark" :disabled="saving">
              <span v-if="saving">Enregistrement...</span>
              <span v-else>Enregistrer</span>
            </button>
          </div>
        </form>
      </div>
    </div>

    <div class="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 mb-5">
      <div>
        <h1 class="text-2xl sm:text-3xl text-text">Trajets</h1>
        <p class="text-sm text-textMuted mt-0.5">
          {{ rides.length.toLocaleString('fr-FR') }} trajet{{ rides.length > 1 ? 's' : '' }} au total
          <template v-if="!pending"> · {{ counts.active }} actif{{ counts.active > 1 ? 's' : '' }}</template>
        </p>
      </div>
      <button class="btn-primary self-start sm:self-auto" @click="openCreateModal">
        <Icon name="ph:plus-bold" class="w-4 h-4" />
        Ajouter un trajet
      </button>
    </div>

    <div class="bg-card rounded-card shadow-card overflow-hidden">
      <TableToolbar
        :table="table"
        search-placeholder="Ville, conducteur, plaque…"
        period-label="Date de départ"
        :loading="pending"
        @export="exporter"
        @refresh="fetchData"
      >
        <template #filters>
          <select v-model="statusFilter" class="filter-select" :class="{ 'is-active': statusFilter !== 'all' }" aria-label="Statut">
            <option value="all">Tous les statuts</option>
            <option v-for="s in STATUTS" :key="s.key" :value="s.key">{{ s.label }} ({{ counts[s.key] }})</option>
          </select>
        </template>
      </TableToolbar>

      <TableGrid
        :table="table"
        :loading="pending"
        :row-label="routeLabel"
        empty-title="Aucun trajet pour le moment"
        empty-text="Les trajets publiés par les conducteurs apparaîtront ici."
        empty-icon="ph:car-profile"
        @row-click="openDetail"
      >
        <template #cell-route="{ row }">
          <div class="flex items-center gap-3 min-w-[180px]">
            <div class="flex flex-col items-center flex-shrink-0" aria-hidden="true">
              <span class="w-2.5 h-2.5 rounded-full border-2 border-primary"></span>
              <span class="w-0.5 h-3.5 bg-border"></span>
              <span class="w-2.5 h-2.5 rounded-full bg-accent"></span>
            </div>
            <div class="min-w-0">
              <p class="font-semibold text-text truncate max-w-[220px]">{{ ville(row.departure_location) }}</p>
              <p class="font-semibold text-text truncate max-w-[220px]">{{ ville(row.arrival_location) }}</p>
            </div>
          </div>
        </template>
        <template #cell-driver="{ row }">
          <div class="flex items-center gap-2.5 min-w-[150px]">
            <span class="w-8 h-8 rounded-full bg-primary-light text-primary text-xs font-bold flex items-center justify-center flex-shrink-0">
              {{ (row.driver_details?.full_name || row.driver_details?.phone || '?').charAt(0).toUpperCase() }}
            </span>
            <div class="min-w-0">
              <p class="font-medium text-text truncate">{{ row.driver_details?.full_name || 'Sans nom' }}</p>
              <p class="text-xs text-textMuted">{{ row.driver_details?.phone }}</p>
            </div>
          </div>
        </template>
        <template #cell-departure="{ row }">
          <p class="font-medium text-text whitespace-nowrap">{{ formatDate(row.departure_date) }}</p>
          <p class="text-xs text-textMuted">{{ row.departure_time?.slice(0, 5) }}</p>
        </template>
        <template #cell-seats="{ row }">
          <div class="w-16" :title="`${reserved(row)} place(s) réservée(s) sur ${row.total_seats}`">
            <p class="text-sm text-text tabular-nums"><span class="font-semibold">{{ reserved(row) }}</span> / {{ row.total_seats }}</p>
            <div class="mt-1 h-1.5 rounded-full bg-background overflow-hidden">
              <div class="h-full rounded-full bg-primary" :style="{ width: `${fill(row)}%` }"></div>
            </div>
          </div>
        </template>
        <template #cell-price="{ row }">
          <span class="font-bold text-text tabular-nums whitespace-nowrap">{{ formatFcfa(row.price_per_seat) }}</span>
        </template>
        <template #cell-status="{ row }">
          <TableBadge :tone="statut(row).tone">{{ statut(row).label }}</TableBadge>
        </template>
        <template #actions="{ row }">
          <button class="row-action" title="Voir le détail" @click="openDetail(row)"><Icon name="ph:eye" class="w-5 h-5" /></button>
          <button class="row-action" title="Modifier" @click="openEditModal(row)"><Icon name="ph:pencil-simple" class="w-5 h-5" /></button>
          <button class="row-action row-action-danger" title="Supprimer" @click="openDeleteModal(row)"><Icon name="ph:trash" class="w-5 h-5" /></button>
        </template>
      </TableGrid>

      <TablePagination :table="table" />
    </div>

    <TableBulkBar :table="table" @export="exporter">
      <button class="bulk-btn bulk-btn-danger" @click="bulkDelete.show = true">
        <Icon name="ph:trash" class="w-4 h-4" /> Supprimer
      </button>
    </TableBulkBar>

    <TableBulkModal
      :show="bulkDelete.show"
      title="Supprimer les trajets sélectionnés ?"
      description="Les trajets supprimés disparaissent de l'application. Ceux qui ont des réservations, des colis payés ou des versements sont protégés et seront refusés."
      confirm-label="Supprimer"
      tone="danger"
      icon="ph:trash"
      require-text="SUPPRIMER"
      :rows="table.selectedRows.value"
      :item-label="routeLabel"
      :skip="(r) => reserved(r) > 0 ? 'des places sont réservées' : null"
      :action="(r) => fetchApi(`/rides/${r.id}/`, { method: 'DELETE' })"
      @close="bulkDelete.show = false"
      @done="onBulkDeleted"
    />

    <TableDrawer
      :show="!!detail"
      :title="detail ? routeLabel(detail) : ''"
      :subtitle="detail ? `${formatDate(detail.departure_date)} à ${detail.departure_time?.slice(0, 5)}` : ''"
      icon="ph:car-profile-fill"
      :badges="detail ? [{ label: statut(detail).label, tone: statut(detail).tone }] : []"
      :sections="detailSections"
      @close="detail = null"
    >
      <p v-if="detail?.description" class="text-sm text-textLight bg-background rounded-2xl p-4">« {{ detail.description }} »</p>
      <template #actions>
        <button class="btn-secondary" @click="openEditModal(detail); detail = null">
          <Icon name="ph:pencil-simple" class="w-4 h-4" /> Modifier
        </button>
        <button class="btn-danger" @click="openDeleteModal(detail); detail = null">
          <Icon name="ph:trash" class="w-4 h-4" /> Supprimer
        </button>
      </template>
    </TableDrawer>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, computed, reactive } from 'vue'
import { useDataTable, type Column, type DrawerSection } from '~/composables/useDataTable'
import { useTableExport } from '~/composables/useTableExport'
import { formatDate, formatFcfa, formatNumber, rideDate } from '~/utils/tableExport'

const { fetchApi } = useApi()
const { fetchAll } = useFetchAll()

const rides = ref<any[]>([])
const users = ref<any[]>([])
const vehicles = ref<any[]>([])
const pending = ref(true)
const saving = ref(false)
const statusFilter = ref('all')

const toast = reactive({ show: false, type: 'success' as any, title: '', message: '' })
const deleteModal = reactive({ show: false, ride: null as any })
const formModal = reactive({ show: false, isEdit: false, rideId: null as any })
const bulkDelete = reactive({ show: false })
const detail = ref<any | null>(null)
const formData = reactive({
  driver: '', vehicle: '', departure_location: '', arrival_location: '',
  departure_date: '', departure_time: '', price_per_seat: 0,
  total_seats: 4, seats_available: 4, status: 'active', description: ''
})

function showToast(type: string, title: string, msg = '') {
  toast.type = type; toast.title = title; toast.message = msg; toast.show = true
}

// --- Présentation ---
/** « Étoile Rouge, Cotonou, Bénin » → « Étoile Rouge, Cotonou » */
const ville = (lieu?: string) => (lieuLisible(lieu) || '—').replace(/,\s*Bénin$/i, '')
const routeLabel = (r: any) => `${ville(r.departure_location)} → ${ville(r.arrival_location)}`
const reserved = (r: any) => Math.max(0, (r.total_seats || 0) - (r.seats_available || 0))
const fill = (r: any) => (r.total_seats ? Math.round((reserved(r) / r.total_seats) * 100) : 0)

const STATUTS = [
  { key: 'active', label: 'Actifs', tone: 'success' },
  { key: 'past', label: 'Date passée', tone: 'warning' },
  { key: 'completed', label: 'Terminés', tone: 'neutral' },
  { key: 'cancelled', label: 'Annulés', tone: 'danger' },
] as const

function statutKey(r: any): typeof STATUTS[number]['key'] {
  if (r.status === 'cancelled') return 'cancelled'
  if (r.status === 'completed') return 'completed'
  const d = rideDate(r.departure_date, r.departure_time)
  if (d && d.getTime() < Date.now() - 6 * 3600 * 1000) return 'past'
  return 'active'
}
const LIBELLES = { active: 'Actif', past: 'Date passée', completed: 'Terminé', cancelled: 'Annulé' } as const
const statut = (r: any) => {
  const key = statutKey(r)
  return { key, label: LIBELLES[key], tone: STATUTS.find((s) => s.key === key)!.tone }
}

const counts = computed(() => {
  const c: Record<string, number> = { active: 0, past: 0, completed: 0, cancelled: 0 }
  rides.value.forEach((r) => { c[statutKey(r)]++ })
  return c
})

// --- Tableau ---
const columns: Column[] = [
  { key: 'route', label: 'Itinéraire', sortable: true, value: routeLabel },
  { key: 'driver', label: 'Conducteur', sortable: true, value: (r) => r.driver_details?.full_name || r.driver_details?.phone || '' },
  { key: 'departure', label: 'Départ', sortable: true, value: (r) => rideDate(r.departure_date, r.departure_time), exportValue: (r) => `${formatDate(r.departure_date)} ${r.departure_time?.slice(0, 5) || ''}` },
  { key: 'seats', label: 'Réservées', sortable: true, value: reserved, exportValue: (r) => `${reserved(r)} / ${r.total_seats}` },
  { key: 'price', label: 'Prix / place (FCFA)', sortable: true, align: 'right', numeric: true, value: (r) => Number(r.price_per_seat) || 0, exportValue: (r) => formatNumber(r.price_per_seat) },
  { key: 'status', label: 'Statut', sortable: true, value: (r) => statut(r).label },
  { key: 'driver_phone', label: 'Téléphone conducteur', exportOnly: true, value: (r) => r.driver_details?.phone },
  { key: 'vehicle', label: 'Véhicule', exportOnly: true, value: (r) => r.vehicle_details ? `${r.vehicle_details.brand_model || ''} ${r.vehicle_details.license_plate || ''}`.trim() : '' },
  { key: 'driver_payout', label: 'Gain conducteur / place (FCFA)', exportOnly: true, numeric: true, value: (r) => Number(r.driver_payout) || 0, exportValue: (r) => formatNumber(r.driver_payout) },
  { key: 'commission', label: 'Commission Zemy / place (FCFA)', exportOnly: true, numeric: true, value: (r) => Number(r.zemy_commission) || 0, exportValue: (r) => formatNumber(r.zemy_commission) },
  { key: 'id', label: 'Identifiant', exportOnly: true, value: (r) => r.id },
]

const table = useDataTable({
  rows: rides,
  columns,
  searchText: (r) => [r.departure_location, r.arrival_location, r.driver_details?.full_name, r.driver_details?.phone, r.vehicle_details?.license_plate, r.vehicle_details?.brand_model, r.description],
  dateOf: (r) => rideDate(r.departure_date, r.departure_time),
  filter: computed(() => (r: any) => statusFilter.value === 'all' || statutKey(r) === statusFilter.value),
  defaultSort: { key: 'departure', dir: 'desc' },
})

const exporter = useTableExport({
  title: 'Trajets',
  table,
  periodName: 'Départ',
  filters: () => [statusFilter.value !== 'all' && `Statut : ${STATUTS.find((s) => s.key === statusFilter.value)?.label}`],
  totals: (rows) => [`${rows.length} trajet${rows.length > 1 ? 's' : ''}`, `${rows.reduce((n, r) => n + reserved(r), 0)} places réservées`],
  onBlocked: () => showToast('warning', 'Rapport bloqué', 'Autorisez les fenêtres pop-up pour ce site, puis réessayez.'),
})

const detailSections = computed<DrawerSection[]>(() => {
  const r = detail.value
  if (!r) return []
  const v = r.vehicle_details
  const oui = (b: boolean) => (b ? 'Oui' : 'Non')
  return [
    { title: 'Itinéraire', items: [
      { label: 'Départ', value: lieuLisible(r.departure_location) },
      { label: 'Arrivée', value: lieuLisible(r.arrival_location) },
      { label: 'Distance', value: r.distance_km ? `${formatNumber(r.distance_km)} km` : null },
      { label: 'Durée estimée', value: r.duration_min ? `${r.duration_min} min` : null },
    ] },
    { title: 'Places et prix', items: [
      { label: 'Places réservées', value: `${reserved(r)} sur ${r.total_seats}`, strong: true },
      { label: 'Prix payé par place', value: formatFcfa(r.price_per_seat), strong: true },
      { label: 'Gain du conducteur / place', value: formatFcfa(r.driver_payout) },
      { label: 'Commission Zemy / place', value: formatFcfa(r.zemy_commission) },
      { label: 'Réservation automatique', value: oui(r.auto_accept) },
      { label: 'Colis acceptés', value: r.accepts_parcels ? `Oui (${r.parcels_available ?? 0} / ${r.max_parcels ?? 0} libres)` : 'Non' },
    ] },
    { title: 'Conducteur', items: [
      { label: 'Nom', value: r.driver_details?.full_name },
      { label: 'Téléphone', value: r.driver_details?.phone },
      { label: 'Note', value: r.driver_details?.rating != null ? `${r.driver_details.rating} / 5` : null },
      { label: 'Identité vérifiée', value: r.driver_details?.is_verified ? 'Oui' : 'Non', tone: r.driver_details?.is_verified ? 'success' : 'warning' },
    ] },
    { title: 'Véhicule', items: v ? [
      { label: 'Modèle', value: v.brand_model },
      { label: 'Couleur', value: v.color },
      { label: 'Plaque', value: v.license_plate, mono: true },
      { label: 'Type', value: v.vehicle_type },
    ] : [{ label: 'Véhicule', value: 'Non renseigné' }] },
    { title: 'Préférences', items: [
      { label: 'Musique', value: oui(r.music) },
      { label: 'Climatisation', value: oui(r.air_conditioner) },
      { label: 'Bagages', value: oui(r.luggage_allowed) },
      { label: 'Fumeur', value: oui(r.smoking) },
    ] },
    { title: 'Référence', items: [{ label: 'Identifiant', value: r.id, mono: true }] },
  ]
})

function openDetail(r: any) {
  detail.value = r
}

function onBulkDeleted({ succeeded, failed }: { succeeded: any[]; failed: any[] }) {
  table.removeRows(succeeded.map((r) => r.id))
  if (succeeded.length) showToast(failed.length ? 'warning' : 'success', `${succeeded.length} trajet${succeeded.length > 1 ? 's' : ''} supprimé${succeeded.length > 1 ? 's' : ''}`, failed.length ? `${failed.length} refusé${failed.length > 1 ? 's' : ''} : voir le détail.` : '')
}

// --- Données ---
async function fetchData() {
  pending.value = true
  try {
    const [r, u, v] = await Promise.all([fetchAll('/rides/'), fetchAll('/users/'), fetchAll('/vehicles/')])
    rides.value = r
    users.value = u
    vehicles.value = v
  } catch {
    showToast('error', 'Erreur', 'Impossible de charger les trajets.')
  } finally {
    pending.value = false
  }
}

function openCreateModal() {
  formModal.isEdit = false
  formModal.rideId = null
  Object.assign(formData, {
    driver: '', vehicle: '', departure_location: '', arrival_location: '',
    departure_date: '', departure_time: '', price_per_seat: 0,
    total_seats: 4, seats_available: 4, status: 'active', description: ''
  })
  formModal.show = true
}

function openEditModal(r: any) {
  formModal.isEdit = true
  formModal.rideId = r.id
  Object.assign(formData, {
    driver: r.driver, vehicle: r.vehicle || '', departure_location: r.departure_location,
    arrival_location: r.arrival_location, departure_date: r.departure_date,
    departure_time: r.departure_time, price_per_seat: r.price_per_seat,
    total_seats: r.total_seats, seats_available: r.seats_available, status: r.status,
    description: r.description || ''
  })
  formModal.show = true
}

function openDeleteModal(r: any) {
  deleteModal.ride = r
  deleteModal.show = true
}

async function saveRide() {
  saving.value = true
  try {
    const payload = { ...formData, vehicle: formData.vehicle || null }
    if (formModal.isEdit) {
      await fetchApi(`/rides/${formModal.rideId}/`, { method: 'PUT', body: payload })
      fetchData()
      showToast('success', 'Trajet modifié')
    } else {
      await fetchApi(`/rides/`, { method: 'POST', body: payload })
      fetchData()
      showToast('success', 'Trajet ajouté')
    }
    formModal.show = false
  } catch (e: any) {
    showToast('error', 'Erreur', e?.data?.error || e.message || 'Erreur lors de la sauvegarde.')
  } finally {
    saving.value = false
  }
}

async function confirmDelete() {
  const r = deleteModal.ride
  deleteModal.show = false
  try {
    await fetchApi(`/rides/${r.id}/`, { method: 'DELETE' })
    table.removeRows([r.id])
    showToast('success', 'Trajet supprimé')
  } catch (e: any) {
    showToast('error', 'Suppression refusée', e?.data?.error || 'Impossible de supprimer ce trajet.')
  }
}

onMounted(fetchData)
</script>
