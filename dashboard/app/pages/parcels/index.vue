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
      title="Supprimer ce colis ?"
      :message="`Vous allez supprimer le colis de ${deleteModal.parcel?.sender_details?.full_name || 'Inconnu'}.`"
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
          <h3 class="text-lg font-bold text-text">{{ formModal.isEdit ? 'Modifier le colis' : 'Ajouter un colis' }}</h3>
          <button @click="formModal.show = false" class="text-textMuted hover:text-text">
            <Icon name="ph:x" class="w-5 h-5" />
          </button>
        </div>
        <form @submit.prevent="saveParcel" class="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
          <div>
            <label class="block text-sm font-medium text-text mb-1">Trajet</label>
            <select v-model="formData.ride" required class="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary/20" :disabled="formModal.isEdit">
              <option value="" disabled>Sélectionner un trajet</option>
              <option v-for="r in rides" :key="r.id" :value="r.id">
                {{ lieuLisible(r.departure_location) }} -> {{ lieuLisible(r.arrival_location) }}
              </option>
            </select>
          </div>
          <div>
            <label class="block text-sm font-medium text-text mb-1">Description</label>
            <input v-model="formData.description" type="text" required class="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary/20">
          </div>
          <div>
            <label class="block text-sm font-medium text-text mb-1">Nom du Destinataire</label>
            <input v-model="formData.receiver_name" type="text" required class="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary/20">
          </div>
          <div>
            <label class="block text-sm font-medium text-text mb-1">Téléphone du Destinataire</label>
            <input v-model="formData.receiver_phone" type="text" required class="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary/20">
          </div>
          <div>
            <label class="block text-sm font-medium text-text mb-1">Statut</label>
            <select v-model="formData.status" required class="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary/20">
              <option value="pending">En attente</option>
              <option value="accepted">Accepté</option>
              <option value="picked_up">Récupéré</option>
              <option value="delivered">Livré</option>
              <option value="cancelled">Annulé</option>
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
        <h1 class="text-2xl sm:text-3xl text-text">Colis</h1>
        <p class="text-sm text-textMuted mt-0.5">{{ parcels.length.toLocaleString('fr-FR') }} colis envoyé{{ parcels.length > 1 ? 's' : '' }} avec les conducteurs Zemy</p>
      </div>
      <button class="btn-primary self-start sm:self-auto" @click="openCreateModal">
        <Icon name="ph:plus-bold" class="w-4 h-4" /> Ajouter un colis
      </button>
    </div>

    <!-- Chiffres -->
    <div class="grid grid-cols-2 lg:grid-cols-5 gap-3 mb-5">
      <div v-for="s in statCards" :key="s.label" class="bg-card rounded-card shadow-card p-4">
        <p class="text-xs font-semibold text-textMuted">{{ s.label }}</p>
        <p class="text-xl font-display tabular-nums mt-1" :class="s.class">{{ s.value }}</p>
      </div>
    </div>

    <div class="bg-card rounded-card shadow-card overflow-hidden">
      <TableToolbar
        :table="table"
        search-placeholder="Contenu, expéditeur, destinataire, ville…"
        period-label="Date d'envoi"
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
        empty-title="Aucun colis"
        empty-text="Les colis confiés aux conducteurs apparaîtront ici."
        empty-icon="ph:package"
        @row-click="openDetail"
      >
        <template #cell-content="{ row }">
          <p class="font-semibold text-text truncate max-w-[220px]">{{ row.description || 'Colis' }}</p>
          <p class="text-xs text-textMuted">{{ row.weight ? `${row.weight} kg` : '' }}{{ row.dimensions ? ` · ${row.dimensions}` : '' }}</p>
        </template>
        <template #cell-route="{ row }">
          <p class="text-text truncate max-w-[220px]">{{ trajet(row) }}</p>
        </template>
        <template #cell-sender="{ row }">
          <p class="font-medium text-text truncate max-w-[160px]">{{ expediteur(row) }}</p>
          <p class="text-xs text-textMuted">{{ row.sender_phone }}</p>
        </template>
        <template #cell-receiver="{ row }">
          <p class="font-medium text-text truncate max-w-[160px]">{{ row.receiver_name }}</p>
          <p class="text-xs text-textMuted">{{ row.receiver_phone }}</p>
        </template>
        <template #cell-price="{ row }">
          <span class="font-bold text-text tabular-nums whitespace-nowrap">{{ formatFcfa(row.price) }}</span>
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
    <div class="h-20"></div>

    <TableBulkBar :table="table" @export="exporter">
      <button class="bulk-btn bulk-btn-danger" @click="bulkDelete = true"><Icon name="ph:trash" class="w-4 h-4" /> Supprimer</button>
    </TableBulkBar>

    <TableBulkModal
      :show="bulkDelete"
      title="Supprimer les colis sélectionnés ?"
      description="Seuls les colis jamais payés et pas encore pris en charge peuvent être supprimés ; les autres sont conservés."
      confirm-label="Supprimer"
      tone="danger"
      icon="ph:trash"
      require-text="SUPPRIMER"
      :rows="table.selectedRows.value"
      :item-label="label"
      :skip="raisonProtection"
      :action="(p) => fetchApi(`/parcels/${p.id}/`, { method: 'DELETE' })"
      @close="bulkDelete = false"
      @done="onBulkDeleted"
    />

    <TableDrawer
      :show="!!detail"
      :title="detail?.description || 'Colis'"
      :subtitle="detail ? trajet(detail) : ''"
      icon="ph:package-fill"
      :badges="detail ? [{ label: statut(detail).label, tone: statut(detail).tone }, { label: paiement(detail), tone: 'neutral' }] : []"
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
import { formatDate, formatFcfa, formatNumber } from '~/utils/tableExport'

const { fetchApi } = useApi()
const { fetchAll } = useFetchAll()

const parcels = ref<any[]>([])
const rides = ref<any[]>([])
const pending = ref(true)
const saving = ref(false)
const statusFilter = ref('all')
const bulkDelete = ref(false)
const detail = ref<any | null>(null)

const toast = reactive({ show: false, type: 'success' as any, title: '', message: '' })
const deleteModal = reactive({ show: false, parcel: null as any })
const formModal = reactive({ show: false, isEdit: false, parcelId: null as any })
const formData = reactive({ ride: '', description: '', receiver_name: '', receiver_phone: '', status: 'pending' })

function showToast(type: string, title: string, msg = '') {
  toast.type = type; toast.title = title; toast.message = msg; toast.show = true
}

const ville = (lieu?: string) => (lieuLisible(lieu) || '—').replace(/,\s*Bénin$/i, '')
const trajet = (p: any) => `${ville(p.pickup_location || p.ride_details?.departure_location)} → ${ville(p.dropoff_location || p.ride_details?.arrival_location)}`
const expediteur = (p: any) => p.sender_name || p.sender_user_details?.full_name || p.sender_user_details?.phone || 'Inconnu'
const label = (p: any) => `${p.description || 'Colis'} (${trajet(p)})`

const STATUTS: Record<string, { label: string; tone: any }> = {
  pending: { label: 'En attente', tone: 'warning' },
  accepted: { label: 'Accepté', tone: 'info' },
  picked_up: { label: 'Récupéré', tone: 'info' },
  in_transit: { label: 'En route', tone: 'info' },
  delivered: { label: 'Livré', tone: 'success' },
  cancelled: { label: 'Annulé', tone: 'danger' },
}
const PAIEMENTS: Record<string, string> = { pending: 'Non payé', escrow: 'Payé (retenu)', paid: 'Versé', refunded: 'Remboursé' }
const statut = (p: any) => STATUTS[p.status] || { label: p.status, tone: 'neutral' }
const paiement = (p: any) => PAIEMENTS[p.payment_status] || p.payment_status || '—'

function raisonProtection(p: any): string | null {
  if (['escrow', 'paid', 'refunded'].includes(p.payment_status)) return 'payé, conservé pour la comptabilité'
  if (['picked_up', 'in_transit', 'delivered'].includes(p.status)) return 'en cours de livraison ou livré'
  return null
}

const statCards = computed(() => {
  const actifs = parcels.value.filter((p) => p.status !== 'cancelled')
  return [
    { label: 'Valeur des envois', value: formatFcfa(actifs.reduce((n, p) => n + (Number(p.price) || 0), 0)), class: 'text-text' },
    { label: 'Commissions Zemy', value: formatFcfa(actifs.reduce((n, p) => n + (Number(p.zemy_commission) || 0), 0)), class: 'text-primary' },
    { label: 'En attente', value: parcels.value.filter((p) => ['pending', 'accepted'].includes(p.status)).length, class: 'text-warning-dark' },
    { label: 'Livrés', value: parcels.value.filter((p) => p.status === 'delivered').length, class: 'text-success' },
    { label: 'Annulés', value: parcels.value.filter((p) => p.status === 'cancelled').length, class: 'text-error' },
  ]
})

const columns: Column[] = [
  { key: 'content', label: 'Colis', sortable: true, value: (p) => p.description },
  { key: 'weight', label: 'Poids (kg)', exportOnly: true, numeric: true, value: (p) => p.weight },
  { key: 'size', label: 'Taille', exportOnly: true, value: (p) => p.dimensions },
  { key: 'route', label: 'Trajet', sortable: true, value: trajet },
  { key: 'sender', label: 'Expéditeur', sortable: true, value: expediteur },
  { key: 'sender_phone', label: 'Téléphone expéditeur', exportOnly: true, value: (p) => p.sender_phone },
  { key: 'receiver', label: 'Destinataire', sortable: true, value: (p) => p.receiver_name },
  { key: 'receiver_phone', label: 'Téléphone destinataire', exportOnly: true, value: (p) => p.receiver_phone },
  { key: 'price', label: 'Prix (FCFA)', sortable: true, align: 'right', numeric: true, value: (p) => Number(p.price) || 0, exportValue: (p) => formatNumber(p.price) },
  { key: 'status', label: 'Statut', sortable: true, value: (p) => statut(p).label },
  { key: 'payment', label: 'Paiement', exportOnly: true, value: paiement },
  { key: 'commission', label: 'Commission Zemy (FCFA)', exportOnly: true, numeric: true, value: (p) => Number(p.zemy_commission) || 0, exportValue: (p) => formatNumber(p.zemy_commission) },
  { key: 'created', label: 'Envoyé le', exportOnly: true, value: (p) => p.created_at, exportValue: (p) => formatDate(p.created_at, true) },
  { key: 'id', label: 'Identifiant', exportOnly: true },
]

const table = useDataTable({
  rows: parcels,
  columns,
  searchText: (p) => [p.description, p.sender_name, p.sender_phone, p.receiver_name, p.receiver_phone, p.pickup_location, p.dropoff_location, p.ride_details?.departure_location, p.ride_details?.arrival_location],
  dateOf: (p) => p.created_at,
  filter: computed(() => (p: any) => statusFilter.value === 'all' || p.status === statusFilter.value),
  defaultSort: { key: 'created', dir: 'desc' },
})

const exporter = useTableExport({
  title: 'Colis',
  table,
  periodName: 'Envoi',
  filters: () => [statusFilter.value !== 'all' && `Statut : ${STATUTS[statusFilter.value]?.label}`],
  totals: (rows) => [`${rows.length} colis`, `Valeur : ${formatFcfa(rows.reduce((n, p) => n + (Number(p.price) || 0), 0))}`],
  onBlocked: () => showToast('warning', 'Rapport bloqué', 'Autorisez les fenêtres pop-up pour ce site, puis réessayez.'),
})

const detailSections = computed<DrawerSection[]>(() => {
  const p = detail.value
  if (!p) return []
  return [
    { title: 'Colis', items: [
      { label: 'Contenu', value: p.description },
      { label: 'Poids', value: p.weight ? `${p.weight} kg` : null },
      { label: 'Taille', value: p.dimensions },
      { label: 'Envoyé le', value: formatDate(p.created_at, true) },
    ] },
    { title: 'Itinéraire', items: [
      { label: 'Enlèvement', value: lieuLisible(p.pickup_location) },
      { label: 'Livraison', value: lieuLisible(p.dropoff_location) },
      { label: 'Conducteur', value: p.ride_details?.driver_details?.full_name },
      { label: 'Départ du trajet', value: p.ride_details?.departure_date ? `${formatDate(p.ride_details.departure_date)} à ${p.ride_details.departure_time?.slice(0, 5)}` : null },
    ] },
    { title: 'Expéditeur et destinataire', items: [
      { label: 'Expéditeur', value: expediteur(p) },
      { label: 'Téléphone', value: p.sender_phone },
      { label: 'Destinataire', value: p.receiver_name },
      { label: 'Téléphone', value: p.receiver_phone },
    ] },
    { title: 'Montants', items: [
      { label: 'Prix', value: formatFcfa(p.price), strong: true },
      { label: 'Part du conducteur (en espèces)', value: formatFcfa(p.driver_payout) },
      { label: 'Commission Zemy (en ligne)', value: formatFcfa(p.zemy_commission) },
      { label: 'Paiement', value: paiement(p) },
    ] },
    { title: 'Référence', items: [{ label: 'Identifiant', value: p.id, mono: true }] },
  ]
})

function openDetail(p: any) {
  detail.value = p
}

function onBulkDeleted({ succeeded, failed }: { succeeded: any[]; failed: any[] }) {
  table.removeRows(succeeded.map((p) => p.id))
  if (succeeded.length) showToast(failed.length ? 'warning' : 'success', `${succeeded.length} colis supprimé${succeeded.length > 1 ? 's' : ''}`, failed.length ? `${failed.length} refusé${failed.length > 1 ? 's' : ''} : voir le détail.` : '')
}

async function fetchData() {
  pending.value = true
  try {
    const [p, r] = await Promise.all([fetchAll('/parcels/'), fetchAll('/rides/')])
    parcels.value = p
    rides.value = r
  } catch {
    showToast('error', 'Erreur', 'Impossible de charger les données.')
  } finally {
    pending.value = false
  }
}

function openCreateModal() {
  formModal.isEdit = false
  formModal.parcelId = null
  Object.assign(formData, { ride: '', description: '', receiver_name: '', receiver_phone: '', status: 'pending' })
  formModal.show = true
}

function openEditModal(p: any) {
  formModal.isEdit = true
  formModal.parcelId = p.id
  Object.assign(formData, { ride: p.ride, description: p.description, receiver_name: p.receiver_name, receiver_phone: p.receiver_phone, status: p.status })
  formModal.show = true
}

function openDeleteModal(p: any) {
  deleteModal.parcel = p
  deleteModal.show = true
}

async function saveParcel() {
  saving.value = true
  try {
    const payload = { ...formData }
    if (formModal.isEdit) {
      await fetchApi(`/parcels/${formModal.parcelId}/`, { method: 'PUT', body: payload })
      showToast('success', 'Colis modifié')
    } else {
      await fetchApi(`/parcels/`, { method: 'POST', body: payload })
      showToast('success', 'Colis ajouté')
    }
    fetchData()
    formModal.show = false
  } catch (e: any) {
    showToast('error', 'Erreur', e?.data?.error || e.message || 'Vérifiez les informations saisies.')
  } finally {
    saving.value = false
  }
}

async function confirmDelete() {
  const p = deleteModal.parcel
  deleteModal.show = false
  try {
    await fetchApi(`/parcels/${p.id}/`, { method: 'DELETE' })
    table.removeRows([p.id])
    showToast('success', 'Colis supprimé')
  } catch (e: any) {
    showToast('error', 'Suppression refusée', e?.data?.error || 'Impossible de supprimer ce colis.')
  }
}

onMounted(fetchData)
</script>
