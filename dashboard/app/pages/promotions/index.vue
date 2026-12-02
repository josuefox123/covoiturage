<!--
==========================================================
Fichier :
index.vue (promotions)

Description :
Offres spéciales affichées dans le carrousel de l'application mobile :
activation du carrousel, liste par position avec recherche, statut,
sélection, activation / désactivation / suppression en groupe, rapport
Excel / PDF, création et modification (image, position, statut).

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

    <!-- Alert Modal (confirmation suppression) -->
    <AlertModal
      :show="deleteModal.show"
      type="danger"
      title="Supprimer cette promotion ?"
      :message="`Vous allez supprimer définitivement l'offre '${deleteModal.promo?.title}'. Cette action est irréversible.`"
      confirm-text="Oui, supprimer"
      cancel-text="Annuler"
      :show-cancel="true"
      @close="deleteModal.show = false"
      @confirm="confirmDelete"
    />

    <!-- Modal Formulaire (Ajout / Edition) -->
    <div v-if="formModal.show" class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
      <div class="bg-card w-full max-w-lg rounded-2xl shadow-xl overflow-hidden flex flex-col max-h-[90vh]">
        <div class="px-6 py-4 border-b border-border flex items-center justify-between">
          <h2 class="text-xl font-bold text-text">{{ formModal.isEditing ? 'Modifier la promotion' : 'Nouvelle promotion' }}</h2>
          <button @click="closeFormModal" class="p-2 text-textMuted hover:bg-background rounded-full transition-colors">
            <Icon name="ph:x" class="w-5 h-5" />
          </button>
        </div>
        <div class="p-6 overflow-y-auto flex-1 space-y-4">
          
          <div>
            <label class="block text-sm font-medium text-text mb-1">Nom (interne) *</label>
            <input v-model="form.title" type="text" class="w-full px-3 py-2 border border-border rounded-lg bg-background text-text focus:outline-none focus:border-primary" placeholder="Identifiant de la promotion (ex: Promo été)" />
          </div>



          <div class="flex gap-4">
            <div class="flex-1">
              <label class="block text-sm font-medium text-text mb-1">Position (Ordre)</label>
              <input v-model.number="form.position" type="number" class="w-full px-3 py-2 border border-border rounded-lg bg-background text-text focus:outline-none focus:border-primary" />
            </div>
            <div class="flex-1 flex items-end">
              <label class="flex items-center space-x-2 pb-2 cursor-pointer">
                <input type="checkbox" v-model="form.is_active" class="rounded text-primary focus:ring-primary h-5 w-5 border-gray-300" />
                <span class="text-sm font-medium text-text">Active</span>
              </label>
            </div>
          </div>

          <div>
            <label class="block text-sm font-medium text-text mb-1">Image de fond *</label>
            <input type="file" @change="onFileChange" accept="image/*" class="w-full text-sm text-textMuted file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-primary/10 file:text-primary hover:file:bg-primary/20 cursor-pointer" />
            <p class="text-xs text-textMuted mt-1">Dimensions recommandées : 280x140 pixels (format 2:1).</p>
            <div v-if="imagePreview || formModal.promo?.image" class="mt-2 h-32 w-full rounded-lg overflow-hidden border border-border relative">
              <img :src="imagePreview || formModal.promo?.image" class="w-full h-full object-cover" />
            </div>
          </div>

        </div>
        <div class="px-6 py-4 border-t border-border flex justify-end gap-3 bg-background/50">
          <button @click="closeFormModal" class="px-4 py-2 font-medium text-textLight hover:text-text transition-colors">Annuler</button>
          <button @click="savePromotion" class="px-4 py-2 bg-primary text-white font-medium rounded-lg hover:bg-primary-dark transition-colors shadow-sm disabled:opacity-50" :disabled="saving">
            <Icon v-if="saving" name="ph:spinner-gap" class="w-5 h-5 animate-spin inline mr-2" />
            Enregistrer
          </button>
        </div>
      </div>
    </div>

    <div class="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 mb-5">
      <div>
        <h1 class="text-2xl sm:text-3xl text-text">Promotions</h1>
        <p class="text-sm text-textMuted mt-0.5">{{ sousTitre }}</p>
      </div>
      <button class="btn-primary self-start sm:self-auto" @click="openCreateModal">
        <Icon name="ph:plus-bold" class="w-4 h-4" /> Nouvelle promotion
      </button>
    </div>

    <!-- Carrousel de l'application -->
    <div class="bg-card rounded-card shadow-card p-5 mb-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
      <div class="flex items-start gap-3">
        <div class="w-10 h-10 rounded-xl bg-primary-light flex items-center justify-center shrink-0">
          <Icon name="ph:device-mobile" class="w-5 h-5 text-primary" />
        </div>
        <div>
          <h2 class="text-base font-bold text-text">Section « Offres spéciales » de l'application</h2>
          <p class="text-sm text-textMuted mt-0.5">Affiche ou masque le carrousel des promotions sur l'écran d'accueil de l'application mobile.</p>
        </div>
      </div>
      <label class="flex items-center gap-3 cursor-pointer self-start sm:self-auto">
        <span class="text-sm font-semibold" :class="mobileSettings.show_promotions ? 'text-primary' : 'text-textLight'">
          {{ mobileSettings.show_promotions ? 'Affichée' : 'Masquée' }}
        </span>
        <span class="relative inline-flex items-center">
          <input v-model="mobileSettings.show_promotions" type="checkbox" class="sr-only peer" @change="saveMobileSettings">
          <span class="w-11 h-6 bg-gray-200 rounded-full peer-checked:bg-primary transition-colors"></span>
          <span class="absolute left-0.5 top-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform peer-checked:translate-x-5"></span>
        </span>
      </label>
    </div>

    <div class="bg-card rounded-card shadow-card overflow-hidden">
      <TableToolbar
        :table="table"
        search-placeholder="Nom de la promotion…"
        :loading="pending"
        @export="exporter"
        @refresh="fetchPromotions"
      >
        <template #filters>
          <select v-model="statusFilter" class="filter-select" :class="{ 'is-active': statusFilter !== 'all' }" aria-label="Statut">
            <option value="all">Actives et désactivées</option>
            <option value="active">Actives</option>
            <option value="inactive">Désactivées</option>
          </select>
        </template>
      </TableToolbar>

      <TableGrid
        :table="table"
        :loading="pending"
        :row-label="(promo) => promo.title"
        empty-title="Aucune promotion"
        empty-text="Créez une offre : elle s'affichera dans le carrousel de l'application."
        empty-icon="ph:star"
        @row-click="openEditModal"
      >
        <template #cell-position="{ row }">
          <span class="inline-flex w-8 h-8 rounded-lg bg-background border border-border items-center justify-center font-bold text-textLight tabular-nums">{{ row.position }}</span>
        </template>
        <template #cell-offer="{ row }">
          <div class="flex items-center gap-3">
            <div class="w-24 h-12 rounded-lg bg-background border border-border overflow-hidden shrink-0 flex items-center justify-center">
              <img v-if="row.image" :src="row.image" alt="" class="w-full h-full object-cover">
              <Icon v-else name="ph:image" class="w-5 h-5 text-textMuted" />
            </div>
            <p class="font-semibold text-text truncate max-w-[260px]">{{ row.title }}</p>
          </div>
        </template>
        <template #cell-status="{ row }">
          <button
            type="button"
            class="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-full transition-opacity hover:opacity-80"
            :class="row.is_active ? 'bg-success-light text-success' : 'bg-background text-textLight border border-border'"
            :title="row.is_active ? 'Cliquer pour désactiver' : 'Cliquer pour activer'"
            @click.stop="toggleActive(row)"
          >
            <span class="w-1.5 h-1.5 rounded-full" :class="row.is_active ? 'bg-success' : 'bg-gray-400'"></span>
            {{ row.is_active ? 'Active' : 'Désactivée' }}
          </button>
        </template>
        <template #actions="{ row }">
          <button class="row-action" title="Modifier" @click="openEditModal(row)"><Icon name="ph:pencil-simple" class="w-5 h-5" /></button>
          <button class="row-action row-action-danger" title="Supprimer" @click="openDeleteModal(row)"><Icon name="ph:trash" class="w-5 h-5" /></button>
        </template>
      </TableGrid>

      <TablePagination :table="table" />
    </div>
    <div class="h-20"></div>

    <TableBulkBar :table="table" @export="exporter">
      <button class="bulk-btn" @click="actionGroupe = 'activer'"><Icon name="ph:eye" class="w-4 h-4" /> Activer</button>
      <button class="bulk-btn" @click="actionGroupe = 'desactiver'"><Icon name="ph:eye-slash" class="w-4 h-4" /> Désactiver</button>
      <button class="bulk-btn bulk-btn-danger" @click="actionGroupe = 'supprimer'"><Icon name="ph:trash" class="w-4 h-4" /> Supprimer</button>
    </TableBulkBar>

    <TableBulkModal
      :show="actionGroupe === 'activer' || actionGroupe === 'desactiver'"
      :title="actionGroupe === 'activer' ? 'Activer les promotions sélectionnées ?' : 'Désactiver les promotions sélectionnées ?'"
      :description="actionGroupe === 'activer' ? 'Elles apparaîtront dans le carrousel de l\'application.' : 'Elles disparaissent du carrousel, sans être supprimées.'"
      :confirm-label="actionGroupe === 'activer' ? 'Activer' : 'Désactiver'"
      tone="primary"
      :icon="actionGroupe === 'activer' ? 'ph:eye' : 'ph:eye-slash'"
      :rows="table.selectedRows.value"
      :item-label="(promo) => promo.title"
      :skip="(promo) => (promo.is_active === (actionGroupe === 'activer') ? 'Déjà dans cet état.' : null)"
      :action="(promo) => fetchApi(`/promotions/${promo.id}/`, { method: 'PATCH', body: { is_active: actionGroupe === 'activer' } })"
      @close="actionGroupe = null"
      @done="apresGroupe"
    />

    <TableBulkModal
      :show="actionGroupe === 'supprimer'"
      title="Supprimer les promotions sélectionnées ?"
      description="Elles disparaissent définitivement de l'application."
      confirm-label="Supprimer"
      tone="danger"
      icon="ph:trash"
      require-text="SUPPRIMER"
      :rows="table.selectedRows.value"
      :item-label="(promo) => promo.title"
      :action="(promo) => fetchApi(`/promotions/${promo.id}/`, { method: 'DELETE' })"
      @close="actionGroupe = null"
      @done="apresGroupe"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, reactive, computed } from 'vue'
import { useDataTable, type Column } from '~/composables/useDataTable'
import { useTableExport } from '~/composables/useTableExport'

useHead({ title: 'Promotions' })

const { fetchApi } = useApi()
const { fetchAll } = useFetchAll()

const predefinedIcons = [
  'star-outline', 'star', 'gift-outline', 'gift', 
  'car-outline', 'car', 'flash-outline', 'flash', 
  'pricetag-outline', 'pricetag', 'wallet-outline', 'wallet',
  'cash-outline', 'cash', 'calendar-outline', 'calendar',
  'time-outline', 'time', 'people-outline', 'people',
  'location-outline', 'location', 'navigate-outline', 'navigate',
  'leaf-outline', 'leaf', 'shield-checkmark-outline', 'shield-checkmark',
  'trophy-outline', 'trophy', 'heart-outline', 'heart',
  'rocket-outline', 'rocket', 'diamond-outline', 'diamond'
]

// --- State ---
const promotions = ref<any[]>([])
const pending = ref(true)
const showIconSelector = ref(false)

const mobileSettings = reactive({
  show_promotions: true
})

const statusFilter = ref('all')
const actionGroupe = ref<'activer' | 'desactiver' | 'supprimer' | null>(null)

const columns: Column[] = [
  { key: 'position', label: 'Position', sortable: true, align: 'center', numeric: true, value: (p) => Number(p.position) || 0 },
  { key: 'offer', label: 'Offre', sortable: true, value: (p) => p.title },
  { key: 'status', label: 'Statut', sortable: true, value: (p) => (p.is_active ? 'Active' : 'Désactivée') },
]

const table = useDataTable({
  rows: promotions,
  columns,
  searchText: (p) => [p.title, p.subtitle],
  filter: computed(() => (p: any) => statusFilter.value === 'all' || (statusFilter.value === 'active' ? p.is_active : !p.is_active)),
  defaultSort: { key: 'position', dir: 'asc' },
})

const sousTitre = computed(() => {
  const n = promotions.value.length
  const actives = promotions.value.filter((p) => p.is_active).length
  return `${n} promotion${n > 1 ? 's' : ''} · ${actives} active${actives > 1 ? 's' : ''} dans l'application`
})

const exporter = useTableExport({
  title: 'Promotions',
  table,
  filters: () => [statusFilter.value !== 'all' && (statusFilter.value === 'active' ? 'Actives' : 'Désactivées')],
  totals: (rows) => [`${rows.length} promotion${rows.length > 1 ? 's' : ''}`],
  onBlocked: () => showToast('warning', 'Rapport bloqué', 'Autorisez les fenêtres pop-up pour ce site, puis réessayez.'),
})

function apresGroupe({ succeeded, failed }: { succeeded: any[]; failed: any[] }) {
  if (succeeded.length) {
    const n = succeeded.length
    showToast(failed.length ? 'warning' : 'success', `${n} promotion${n > 1 ? 's' : ''} mise${n > 1 ? 's' : ''} à jour`, failed.length ? `${failed.length} non modifiée${failed.length > 1 ? 's' : ''}.` : '')
  }
  table.clearSelection()
  fetchPromotions()
}

// --- Modals ---
const deleteModal = reactive({ show: false, promo: null as any })
const formModal = reactive({ show: false, isEditing: false, promo: null as any })
const saving = ref(false)

// --- Form State ---
const form = reactive({
  title: '',
  subtitle: '',
  color: '#2563EB',
  icon: '',
  position: 0,
  is_active: true
})
const selectedFile = ref<File | null>(null)
const imagePreview = ref<string | null>(null)

// --- Toast ---
const toast = reactive({
  show: false,
  type: 'success' as 'success' | 'error' | 'warning' | 'info',
  title: '',
  message: '',
})

function showToast(type: typeof toast.type, title: string, message = '') {
  toast.type = type
  toast.title = title
  toast.message = message
  toast.show = true
}

// --- API ---
async function fetchMobileSettings() {
  try {
    const data = await fetchApi<any>('/mobile-settings/')
    if (data) {
      mobileSettings.show_promotions = data.show_promotions
    }
  } catch {
    showToast('error', 'Erreur', 'Impossible de récupérer les paramètres mobiles.')
  }
}

async function saveMobileSettings() {
  try {
    await fetchApi('/mobile-settings/', {
      method: 'PUT',
      body: { show_promotions: mobileSettings.show_promotions }
    })
    showToast('success', 'Enregistré', 'Les paramètres mobiles ont été mis à jour avec succès.')
  } catch {
    showToast('error', 'Erreur', 'Impossible d\'enregistrer les paramètres mobiles.')
    mobileSettings.show_promotions = !mobileSettings.show_promotions
  }
}

async function fetchPromotions() {
  pending.value = true
  try {
    promotions.value = await fetchAll('/promotions/')
    // Sort by position
    promotions.value.sort((a, b) => a.position - b.position)
  } catch {
    showToast('error', 'Erreur', 'Impossible de récupérer les promotions.')
  } finally {
    pending.value = false
  }
}

// --- Handlers ---
function openCreateModal() {
  form.title = ''
  form.subtitle = ''
  form.color = '#2563EB'
  form.icon = ''
  form.position = promotions.value.length
  form.is_active = true
  selectedFile.value = null
  imagePreview.value = null
  showIconSelector.value = false
  
  formModal.promo = null
  formModal.isEditing = false
  formModal.show = true
}

function openEditModal(promo: any) {
  form.title = promo.title
  form.subtitle = promo.subtitle || ''
  form.color = promo.color || '#2563EB'
  form.icon = promo.icon || ''
  form.position = promo.position || 0
  form.is_active = promo.is_active
  selectedFile.value = null
  imagePreview.value = null
  showIconSelector.value = false
  
  formModal.promo = promo
  formModal.isEditing = true
  formModal.show = true
}

function closeFormModal() {
  formModal.show = false
}

function onFileChange(e: any) {
  const file = e.target.files[0]
  if (file) {
    selectedFile.value = file
    const reader = new FileReader()
    reader.onload = e => {
      imagePreview.value = e.target?.result as string
    }
    reader.readAsDataURL(file)
  }
}

async function savePromotion() {
  if (!form.title) {
    showToast('error', 'Erreur', 'Le titre est obligatoire.')
    return
  }
  if (!formModal.isEditing && !selectedFile.value) {
    showToast('error', 'Erreur', 'Une image est obligatoire pour une nouvelle promotion.')
    return
  }

  saving.value = true
  try {
    const formData = new FormData()
    formData.append('title', form.title)
    if (form.subtitle) formData.append('subtitle', form.subtitle)
    formData.append('color', form.color)
    if (form.icon) formData.append('icon', form.icon)
    formData.append('position', form.position.toString())
    formData.append('is_active', form.is_active.toString())
    
    if (selectedFile.value) {
      formData.append('image', selectedFile.value)
    }

    if (formModal.isEditing) {
      const res = await fetchApi<any>(`/promotions/${formModal.promo.id}/`, {
        method: 'PATCH',
        body: formData
      })
      const idx = promotions.value.findIndex(p => p.id === formModal.promo.id)
      if (idx !== -1) promotions.value.splice(idx, 1, res)
      showToast('success', 'Succès', 'Promotion modifiée.')
    } else {
      const res = await fetchApi<any>('/promotions/', {
        method: 'POST',
        body: formData
      })
      promotions.value.push(res)
      showToast('success', 'Succès', 'Promotion créée.')
    }
    
    promotions.value.sort((a, b) => a.position - b.position)
    closeFormModal()
  } catch (err) {
    console.error(err)
    showToast('error', 'Erreur', 'Impossible de sauvegarder la promotion.')
  } finally {
    saving.value = false
  }
}

function openDeleteModal(promo: any) {
  deleteModal.promo = promo
  deleteModal.show = true
}

async function confirmDelete() {
  const promo = deleteModal.promo
  deleteModal.show = false
  try {
    await fetchApi(`/promotions/${promo.id}/`, { method: 'DELETE' })
    promotions.value = promotions.value.filter(p => p.id !== promo.id)
    showToast('success', 'Supprimée', 'La promotion a été supprimée.')
  } catch {
    showToast('error', 'Erreur', 'Impossible de supprimer la promotion.')
  }
}

async function toggleActive(promo: any) {
  try {
    const newStatus = !promo.is_active
    await fetchApi(`/promotions/${promo.id}/`, {
      method: 'PATCH',
      body: { is_active: newStatus }
    })
    promo.is_active = newStatus
    showToast('success', 'Succès', `Promotion ${newStatus ? 'activée' : 'désactivée'}.`)
  } catch {
    showToast('error', 'Erreur', 'Impossible de modifier le statut.')
  }
}

onMounted(async () => {
  await fetchPromotions()
  await fetchMobileSettings()
})
</script>
