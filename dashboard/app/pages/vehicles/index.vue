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
      title="Supprimer ce véhicule ?"
      :message="`Vous allez supprimer définitivement le véhicule ${deleteModal.vehicle?.brand_model} (${deleteModal.vehicle?.license_plate}).`"
      confirm-text="Oui, supprimer"
      cancel-text="Annuler"
      :show-cancel="true"
      @close="deleteModal.show = false"
      @confirm="confirmDelete"
    />

    <!-- Form Modal (Ajouter / Modifier) -->
    <div v-if="formModal.show" class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
      <div class="bg-card w-full max-w-2xl rounded-2xl shadow-xl overflow-hidden" @click.stop>
        <div class="px-6 py-4 border-b border-border flex justify-between items-center bg-background/50">
          <h3 class="text-lg font-bold text-text">{{ formModal.isEdit ? 'Modifier le véhicule' : 'Ajouter un véhicule' }}</h3>
          <button @click="formModal.show = false" class="text-textMuted hover:text-text">
            <Icon name="ph:x" class="w-5 h-5" />
          </button>
        </div>
        <form @submit.prevent="saveVehicle" class="p-6">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <!-- Colonne 1: Infos Véhicule -->
            <div class="space-y-4">
              <h4 class="font-semibold text-primary mb-2 flex items-center gap-2">
                <Icon name="ph:car" class="w-5 h-5" />
                Informations du Véhicule
              </h4>
              <div>
                <label class="block text-sm font-medium text-text mb-1">Propriétaire</label>
                <select v-model="formData.owner" required class="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary/20 bg-white">
                  <option value="" disabled>Sélectionner un propriétaire</option>
                  <option v-for="u in users" :key="u.id" :value="u.id">
                    {{ u.full_name || u.phone }}
                  </option>
                </select>
              </div>
              <div>
                <label class="block text-sm font-medium text-text mb-1">Type de véhicule</label>
                <select v-model="formData.vehicle_type" required class="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary/20 bg-white">
                  <option value="voiture">Voiture</option>
                  <option value="moto">Moto</option>
                  <option value="tricycle">Tricycle</option>
                </select>
              </div>
              <div>
                <label class="block text-sm font-medium text-text mb-1">Marque & Modèle</label>
                <input v-model="formData.brand_model" type="text" required class="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary/20" placeholder="ex: Peugeot 208">
              </div>
              <div class="grid grid-cols-2 gap-4">
                <div>
                  <label class="block text-sm font-medium text-text mb-1">Immatriculation</label>
                  <input v-model="formData.license_plate" type="text" required class="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary/20" placeholder="ex: AB-123-CD">
                </div>
                <div>
                  <label class="block text-sm font-medium text-text mb-1">Couleur</label>
                  <input v-model="formData.color" type="text" required class="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary/20" placeholder="ex: Noir">
                </div>
              </div>
            </div>

            <!-- Colonne 2: Permis -->
            <div class="space-y-4">
              <h4 class="font-semibold text-primary mb-2 flex items-center gap-2">
                <Icon name="ph:identification-card" class="w-5 h-5" />
                Permis de conduire
              </h4>
              <div v-if="formData.vehicle_type === 'voiture'" class="space-y-4 bg-background/50 p-4 rounded-xl border border-border">
                <div>
                  <label class="block text-sm font-medium text-text mb-1">Numéro de Permis</label>
                  <input v-model="formData.driver_license_number" type="text" class="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary/20 bg-white" placeholder="ex: B-123456">
                </div>
                <div>
                  <label class="block text-sm font-medium text-text mb-1">Expiration du Permis</label>
                  <input v-model="formData.license_expiration" type="date" class="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary/20 bg-white">
                </div>
                <div>
                  <label class="block text-sm font-medium text-text mb-1">Photo du Permis</label>
                  <input type="file" @change="handleFileUpload" accept="image/*" class="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary/20 bg-white text-sm">
                  <p class="text-xs text-textMuted mt-1">Dimensions recommandées : 800x600 pixels (format paysage).</p>
                </div>
              </div>
              <div v-else class="text-sm text-textLight italic p-4 bg-background/50 rounded-xl border border-border">
                Le permis de conduire n'est pas obligatoire pour ce type de véhicule.
              </div>
            </div>
          </div>

          <div class="mt-8 pt-4 border-t border-border flex justify-end space-x-3">
            <button type="button" @click="formModal.show = false" class="px-5 py-2.5 border border-border rounded-xl hover:bg-background font-medium">Annuler</button>
            <button type="submit" class="px-5 py-2.5 bg-primary text-white rounded-xl hover:bg-primary-dark font-medium shadow-sm" :disabled="saving">
              <span v-if="saving">Enregistrement...</span>
              <span v-else>Enregistrer le véhicule</span>
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- En-tête -->
    <div class="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 mb-5">
      <div>
        <h1 class="text-2xl sm:text-3xl text-text">Véhicules</h1>
        <p class="text-sm text-textMuted mt-0.5">
          {{ vehicles.length.toLocaleString('fr-FR') }} véhicule{{ vehicles.length > 1 ? 's' : '' }}
          <template v-if="!pending && counts.expired"> · <span class="text-error font-semibold">{{ counts.expired }} avec un document expiré</span></template>
        </p>
      </div>
      <button class="btn-primary self-start sm:self-auto" @click="openCreateModal">
        <Icon name="ph:plus-bold" class="w-4 h-4" /> Ajouter un véhicule
      </button>
    </div>

    <div class="bg-card rounded-card shadow-card overflow-hidden">
      <TableToolbar
        :table="table"
        search-placeholder="Modèle, plaque, propriétaire, n° de permis…"
        :loading="pending"
        @export="exporter"
        @refresh="fetchData"
      >
        <template #filters>
          <select v-model="typeFilter" class="filter-select" :class="{ 'is-active': typeFilter !== 'all' }" aria-label="Type">
            <option value="all">Tous les types</option>
            <option v-for="(t, key) in TYPES" :key="key" :value="key">{{ t }}</option>
          </select>
          <select v-model="docFilter" class="filter-select" :class="{ 'is-active': docFilter !== 'all' }" aria-label="Documents">
            <option value="all">Tous les documents</option>
            <option value="expired">Document expiré ({{ counts.expired }})</option>
            <option value="missing">Permis non renseigné ({{ counts.missing }})</option>
            <option value="ok">À jour</option>
          </select>
        </template>
      </TableToolbar>

      <TableGrid
        :table="table"
        :loading="pending"
        :row-label="label"
        empty-title="Aucun véhicule"
        empty-text="Les véhicules déclarés par les conducteurs apparaîtront ici."
        empty-icon="ph:steering-wheel"
        @row-click="openDetail"
      >
        <template #cell-vehicle="{ row }">
          <div class="flex items-center gap-3 min-w-[170px]">
            <span class="w-9 h-9 rounded-xl bg-primary-light text-primary flex items-center justify-center flex-shrink-0">
              <Icon :name="row.vehicle_type === 'moto' ? 'ph:motorcycle-fill' : 'ph:car-profile-fill'" class="w-5 h-5" />
            </span>
            <div class="min-w-0">
              <p class="font-semibold text-text truncate">{{ row.brand_model || 'Sans modèle' }}</p>
              <p class="text-xs text-textMuted">{{ TYPES[row.vehicle_type] || row.vehicle_type }}{{ row.color ? ` · ${row.color}` : '' }}</p>
            </div>
          </div>
        </template>
        <template #cell-plate="{ row }">
          <span class="px-2 py-1 bg-background rounded-md border border-border font-mono text-xs font-semibold text-text whitespace-nowrap">{{ row.license_plate || '—' }}</span>
        </template>
        <template #cell-owner="{ row }">
          <p class="font-medium text-text truncate max-w-[170px]">{{ proprietaire(row).nom }}</p>
          <p class="text-xs text-textMuted">{{ proprietaire(row).phone }}</p>
        </template>
        <template #cell-license="{ row }">
          <template v-if="row.driver_license_number">
            <p class="font-medium text-text whitespace-nowrap">{{ row.driver_license_number }}</p>
            <p class="text-xs" :class="expire(row.license_expiration) ? 'text-error font-semibold' : 'text-textMuted'">
              {{ row.license_expiration ? `${expire(row.license_expiration) ? 'Expiré le' : 'Expire le'} ${formatDate(row.license_expiration)}` : 'Sans date' }}
            </p>
          </template>
          <TableBadge v-else tone="warning">Non renseigné</TableBadge>
        </template>
        <template #cell-insurance="{ row }">
          <template v-if="row.insurance_number">
            <p class="font-medium text-text whitespace-nowrap">{{ row.insurance_number }}</p>
            <p class="text-xs" :class="expire(row.insurance_expiration) ? 'text-error font-semibold' : 'text-textMuted'">
              {{ row.insurance_expiration ? `${expire(row.insurance_expiration) ? 'Expirée le' : 'Expire le'} ${formatDate(row.insurance_expiration)}` : 'Sans date' }}
            </p>
          </template>
          <span v-else class="text-textMuted">—</span>
        </template>
        <template #cell-verified="{ row }">
          <TableBadge :tone="row.is_verified ? 'success' : 'neutral'">{{ row.is_verified ? 'Vérifié' : 'Non vérifié' }}</TableBadge>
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
      title="Supprimer les véhicules sélectionnés ?"
      description="Les trajets déjà publiés avec ces véhicules sont conservés, sans les informations du véhicule. Les conducteurs devront déclarer un nouveau véhicule pour publier."
      confirm-label="Supprimer"
      tone="danger"
      icon="ph:trash"
      require-text="SUPPRIMER"
      :rows="table.selectedRows.value"
      :item-label="label"
      :action="(v) => fetchApi(`/vehicles/${v.id}/`, { method: 'DELETE' })"
      @close="bulkDelete = false"
      @done="onBulkDeleted"
    />

    <TableDrawer
      :show="!!detail"
      :title="detail?.brand_model || 'Véhicule'"
      :subtitle="detail?.license_plate"
      icon="ph:car-profile-fill"
      :badges="detail ? [{ label: detail.is_verified ? 'Vérifié' : 'Non vérifié', tone: detail.is_verified ? 'success' : 'neutral' }, ...(documentExpire(detail) ? [{ label: 'Document expiré', tone: 'danger' }] : [])] : []"
      :sections="detailSections"
      @close="detail = null"
    >
      <div v-if="detail && (detail.driver_license_photo || detail.insurance_photo)" class="grid grid-cols-2 gap-3">
        <a v-if="detail.driver_license_photo" :href="getPhotoUrl(detail.driver_license_photo)" target="_blank" rel="noopener" class="group block rounded-2xl border border-border overflow-hidden">
          <img :src="getPhotoUrl(detail.driver_license_photo)" alt="Permis de conduire" class="w-full h-28 object-cover group-hover:opacity-90">
          <p class="text-xs font-semibold text-textLight px-3 py-2">Permis de conduire</p>
        </a>
        <a v-if="detail.insurance_photo" :href="getPhotoUrl(detail.insurance_photo)" target="_blank" rel="noopener" class="group block rounded-2xl border border-border overflow-hidden">
          <img :src="getPhotoUrl(detail.insurance_photo)" alt="Assurance" class="w-full h-28 object-cover group-hover:opacity-90">
          <p class="text-xs font-semibold text-textLight px-3 py-2">Assurance</p>
        </a>
      </div>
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
import { formatDate } from '~/utils/tableExport'

const { fetchApi } = useApi()
const { fetchAll } = useFetchAll()

const vehicles = ref<any[]>([])
const users = ref<any[]>([])
const pending = ref(true)
const saving = ref(false)
const typeFilter = ref('all')
const docFilter = ref('all')
const bulkDelete = ref(false)
const detail = ref<any | null>(null)

const toast = reactive({ show: false, type: 'success' as any, title: '', message: '' })
const deleteModal = reactive({ show: false, vehicle: null as any })
const formModal = reactive({ show: false, isEdit: false, vehicleId: null as any })
const formData = reactive({ owner: '', vehicle_type: 'voiture', brand_model: '', license_plate: '', color: '', driver_license_number: '', license_expiration: '' })
const selectedFile = ref<File | null>(null)
const config = useRuntimeConfig()
const apiBaseUrl = config.public.apiBase ? (config.public.apiBase as string).replace(/\/api\/?$/, '') : 'https://zemybackend.sinustic.com'

function getPhotoUrl(url: string) {
  if (!url) return '/images/logozemy.png'
  if (url.startsWith('http')) return url
  return `${apiBaseUrl}${url.startsWith('/') ? '' : '/'}${url}`
}

function handleFileUpload(event: Event) {
  const target = event.target as HTMLInputElement
  if (target.files && target.files.length > 0) selectedFile.value = target.files[0] || null
}

function showToast(type: string, title: string, msg = '') {
  toast.type = type; toast.title = title; toast.message = msg; toast.show = true
}

const TYPES: Record<string, string> = { voiture: 'Voiture', moto: 'Moto', tricycle: 'Tricycle' }
const expire = (d?: string | null) => !!d && new Date(d) < new Date()
const documentExpire = (v: any) => expire(v.license_expiration) || expire(v.insurance_expiration)
const usersById = computed(() => new Map(users.value.map((u) => [u.id, u])))
const proprietaire = (v: any) => {
  const u = usersById.value.get(v.owner)
  return { nom: u ? (u.full_name || u.phone) : 'Inconnu', phone: u?.phone || '' }
}
const label = (v: any) => `${v.brand_model || 'Véhicule'} (${v.license_plate || 'sans plaque'})`

const counts = computed(() => ({
  expired: vehicles.value.filter(documentExpire).length,
  missing: vehicles.value.filter((v) => v.vehicle_type === 'voiture' && !v.driver_license_number).length,
}))

const columns: Column[] = [
  { key: 'vehicle', label: 'Véhicule', sortable: true, value: (v) => v.brand_model },
  { key: 'type', label: 'Type', exportOnly: true, value: (v) => TYPES[v.vehicle_type] || v.vehicle_type },
  { key: 'color', label: 'Couleur', exportOnly: true, value: (v) => v.color },
  { key: 'plate', label: 'Plaque', sortable: true, value: (v) => v.license_plate },
  { key: 'owner', label: 'Propriétaire', sortable: true, value: (v) => proprietaire(v).nom },
  { key: 'owner_phone', label: 'Téléphone', exportOnly: true, value: (v) => proprietaire(v).phone },
  { key: 'license', label: 'Permis', sortable: true, value: (v) => v.license_expiration || '', exportValue: (v) => v.driver_license_number || '' },
  { key: 'license_exp', label: 'Expiration du permis', exportOnly: true, value: (v) => formatDate(v.license_expiration) },
  { key: 'insurance', label: 'Assurance', sortable: true, value: (v) => v.insurance_expiration || '', exportValue: (v) => v.insurance_number || '' },
  { key: 'insurance_exp', label: "Expiration de l'assurance", exportOnly: true, value: (v) => formatDate(v.insurance_expiration) },
  { key: 'verified', label: 'Statut', sortable: true, value: (v) => (v.is_verified ? 'Vérifié' : 'Non vérifié') },
  { key: 'id', label: 'Identifiant', exportOnly: true },
]

const table = useDataTable({
  rows: vehicles,
  columns,
  searchText: (v) => [v.brand_model, v.license_plate, v.color, v.driver_license_number, v.insurance_number, proprietaire(v).nom, proprietaire(v).phone],
  filter: computed(() => (v: any) => {
    if (typeFilter.value !== 'all' && v.vehicle_type !== typeFilter.value) return false
    if (docFilter.value === 'expired') return documentExpire(v)
    if (docFilter.value === 'missing') return v.vehicle_type === 'voiture' && !v.driver_license_number
    if (docFilter.value === 'ok') return !documentExpire(v) && !!v.driver_license_number
    return true
  }),
  defaultSort: { key: 'vehicle', dir: 'asc' },
})

const exporter = useTableExport({
  title: 'Véhicules',
  table,
  filters: () => [
    typeFilter.value !== 'all' && `Type : ${TYPES[typeFilter.value]}`,
    docFilter.value === 'expired' && 'Documents expirés',
    docFilter.value === 'missing' && 'Permis non renseigné',
    docFilter.value === 'ok' && 'Documents à jour',
  ],
  onBlocked: () => showToast('warning', 'Rapport bloqué', 'Autorisez les fenêtres pop-up pour ce site, puis réessayez.'),
})

const detailSections = computed<DrawerSection[]>(() => {
  const v = detail.value
  if (!v) return []
  return [
    { title: 'Véhicule', items: [
      { label: 'Modèle', value: v.brand_model },
      { label: 'Type', value: TYPES[v.vehicle_type] || v.vehicle_type },
      { label: 'Couleur', value: v.color },
      { label: 'Plaque', value: v.license_plate, mono: true },
    ] },
    { title: 'Propriétaire', items: [
      { label: 'Nom', value: proprietaire(v).nom },
      { label: 'Téléphone', value: proprietaire(v).phone },
    ] },
    { title: 'Documents', items: [
      { label: 'N° de permis', value: v.driver_license_number || 'Non renseigné' },
      { label: 'Permis valable jusqu\'au', value: v.license_expiration ? formatDate(v.license_expiration) : null, tone: v.license_expiration ? (expire(v.license_expiration) ? 'danger' : 'success') : undefined },
      { label: 'N° d\'assurance', value: v.insurance_number || 'Non renseigné' },
      { label: 'Assurance valable jusqu\'au', value: v.insurance_expiration ? formatDate(v.insurance_expiration) : null, tone: v.insurance_expiration ? (expire(v.insurance_expiration) ? 'danger' : 'success') : undefined },
    ] },
    { title: 'Référence', items: [{ label: 'Identifiant', value: v.id, mono: true }] },
  ]
})

function openDetail(v: any) {
  detail.value = v
}

function onBulkDeleted({ succeeded, failed }: { succeeded: any[]; failed: any[] }) {
  table.removeRows(succeeded.map((v) => v.id))
  if (succeeded.length) showToast(failed.length ? 'warning' : 'success', `${succeeded.length} véhicule${succeeded.length > 1 ? 's' : ''} supprimé${succeeded.length > 1 ? 's' : ''}`, failed.length ? `${failed.length} refusé${failed.length > 1 ? 's' : ''} : voir le détail.` : '')
}

async function fetchData() {
  pending.value = true
  try {
    const [v, u] = await Promise.all([fetchAll('/vehicles/'), fetchAll('/users/')])
    vehicles.value = v
    users.value = u
  } catch {
    showToast('error', 'Erreur', 'Impossible de charger les données.')
  } finally {
    pending.value = false
  }
}

function openCreateModal() {
  formModal.isEdit = false
  formModal.vehicleId = null
  Object.assign(formData, { owner: '', vehicle_type: 'voiture', brand_model: '', license_plate: '', color: '', driver_license_number: '', license_expiration: '' })
  selectedFile.value = null
  formModal.show = true
}

function openEditModal(v: any) {
  formModal.isEdit = true
  formModal.vehicleId = v.id
  Object.assign(formData, {
    owner: v.owner, vehicle_type: v.vehicle_type || 'voiture', brand_model: v.brand_model, license_plate: v.license_plate,
    color: v.color, driver_license_number: v.driver_license_number || '', license_expiration: v.license_expiration || '',
  })
  selectedFile.value = null
  formModal.show = true
}

function openDeleteModal(v: any) {
  deleteModal.vehicle = v
  deleteModal.show = true
}

async function saveVehicle() {
  saving.value = true
  try {
    const payload = new FormData()
    payload.append('owner', formData.owner)
    payload.append('vehicle_type', formData.vehicle_type)
    payload.append('brand_model', formData.brand_model)
    payload.append('license_plate', formData.license_plate)
    payload.append('color', formData.color)
    if (formData.vehicle_type === 'voiture') {
      if (formData.driver_license_number) payload.append('driver_license_number', formData.driver_license_number)
      if (formData.license_expiration) payload.append('license_expiration', formData.license_expiration)
      if (selectedFile.value) payload.append('driver_license_photo', selectedFile.value)
    } else {
      payload.append('driver_license_number', '')
      payload.append('license_expiration', '')
    }
    if (formModal.isEdit) {
      const res = await fetchApi(`/vehicles/${formModal.vehicleId}/`, { method: 'PATCH', body: payload })
      const idx = vehicles.value.findIndex((v) => v.id === formModal.vehicleId)
      if (idx !== -1) vehicles.value[idx] = res
      showToast('success', 'Véhicule modifié')
    } else {
      const res = await fetchApi(`/vehicles/`, { method: 'POST', body: payload })
      vehicles.value.unshift(res)
      showToast('success', 'Véhicule ajouté')
    }
    formModal.show = false
  } catch {
    showToast('error', 'Erreur', 'Vérifiez les informations saisies.')
  } finally {
    saving.value = false
  }
}

async function confirmDelete() {
  const v = deleteModal.vehicle
  deleteModal.show = false
  try {
    await fetchApi(`/vehicles/${v.id}/`, { method: 'DELETE' })
    table.removeRows([v.id])
    showToast('success', 'Véhicule supprimé')
  } catch (e: any) {
    showToast('error', 'Suppression refusée', e?.data?.error || 'Impossible de supprimer ce véhicule.')
  }
}

onMounted(fetchData)
</script>
