<!--
==========================================================
Fichier :
index.vue (utilisateurs)

Description :
Utilisateurs en trois onglets (actifs, archivés, administrateurs), liste
complète : recherche, vérification, période (inscription ou archivage),
tri, sélection, archivage / restauration / suppression définitive en
groupe (votre propre compte et les comptes ayant un historique de
paiement sont protégés), rapport Excel / PDF et fiche détaillée.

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

    <ArchiveModal :show="archiveModal.show" :user="archiveModal.user" @close="archiveModal.show = false" @confirm="confirmArchive" />
    <RestoreModal :show="restoreModal.show" :user="restoreModal.user" @close="restoreModal.show = false" @confirm="confirmRestore" />
    <PermanentDeleteModal :show="deleteModal.show" :user="deleteModal.user" @close="deleteModal.show = false" @confirm="confirmPermanentDelete" />
    <UserFormModal :show="formModal.show" :user="formModal.user" @close="formModal.show = false" @saved="onSaved" />

    <!-- Admin Creation Modal -->
    <div v-if="adminModal.show" class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
      <div class="bg-card w-full max-w-md rounded-2xl shadow-xl overflow-hidden animate-fade-in-up">
        <div class="px-6 py-4 border-b border-border flex items-center justify-between">
          <h3 class="text-lg font-semibold text-text">Ajouter un Administrateur</h3>
          <button @click="adminModal.show = false" class="p-1 text-textMuted hover:text-text rounded-lg hover:bg-background transition-colors">
            <Icon name="ph:x" class="w-5 h-5" />
          </button>
        </div>
        <form @submit.prevent="submitAdmin">
          <div class="p-6 space-y-4">
            <div>
              <label class="block text-sm font-medium text-text mb-1">Nom complet *</label>
              <input v-model="adminForm.full_name" required type="text" class="w-full px-3 py-2 rounded-lg border border-border focus:ring-2 focus:ring-primary/20 focus:border-primary text-sm bg-background text-text" placeholder="Ex: Jean Dupont" />
            </div>
            <div>
              <label class="block text-sm font-medium text-text mb-1">Email *</label>
              <input v-model="adminForm.email" required type="email" class="w-full px-3 py-2 rounded-lg border border-border focus:ring-2 focus:ring-primary/20 focus:border-primary text-sm bg-background text-text" placeholder="Ex: admin@zemy.com" />
            </div>
            <div>
              <label class="block text-sm font-medium text-text mb-1">Téléphone</label>
              <input v-model="adminForm.phone" type="text" class="w-full px-3 py-2 rounded-lg border border-border focus:ring-2 focus:ring-primary/20 focus:border-primary text-sm bg-background text-text" placeholder="Ex: +229..." />
            </div>
          </div>
          <div class="px-6 py-4 border-t border-border bg-background/50 flex justify-end gap-3">
            <button type="button" @click="adminModal.show = false" class="px-4 py-2 text-sm font-medium text-text hover:bg-border rounded-xl transition-colors">Annuler</button>
            <button type="submit" :disabled="adminModal.loading" class="px-4 py-2 text-sm font-medium bg-primary text-white hover:bg-primary-dark rounded-xl transition-colors disabled:opacity-50 flex items-center">
              <Icon v-if="adminModal.loading" name="ph:spinner-gap" class="w-4 h-4 mr-2 animate-spin" />
              Créer
            </button>
          </div>
        </form>
      </div>
    </div>

    <div class="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 mb-5">
      <div>
        <h1 class="text-2xl sm:text-3xl text-text">Utilisateurs</h1>
        <p class="text-sm text-textMuted mt-0.5">{{ subtitle }}</p>
      </div>
      <button v-if="activeTab === 'active'" class="btn-primary self-start sm:self-auto" @click="openCreateModal">
        <Icon name="ph:user-plus-bold" class="w-4 h-4" /> Ajouter un utilisateur
      </button>
      <button v-if="activeTab === 'admins'" class="btn-primary self-start sm:self-auto" @click="openAdminModal">
        <Icon name="ph:shield-plus-bold" class="w-4 h-4" /> Ajouter un administrateur
      </button>
    </div>

    <!-- Onglets -->
    <div class="inline-flex bg-card rounded-xl p-1 shadow-card mb-5 overflow-x-auto max-w-full" role="tablist">
      <button
        v-for="tab in TABS"
        :key="tab.key"
        role="tab"
        :aria-selected="activeTab === tab.key"
        class="h-9 px-4 rounded-lg text-sm font-semibold flex items-center gap-2 whitespace-nowrap transition-colors"
        :class="activeTab === tab.key ? 'bg-primary text-white shadow-active' : 'text-textLight hover:text-primary'"
        @click="activeTab = tab.key"
      >
        <Icon :name="tab.icon" class="w-4 h-4" />
        {{ tab.label }}
      </button>
    </div>

    <div class="bg-card rounded-card shadow-card overflow-hidden">
      <TableToolbar
        :table="table"
        :search-placeholder="activeTab === 'archived' ? 'Nom, téléphone, e-mail, raison…' : 'Nom, téléphone ou e-mail…'"
        :period-label="activeTab === 'archived' ? 'Date d\'archivage' : 'Date d\'inscription'"
        :loading="pending"
        @export="exporter"
        @refresh="fetchUsers"
      >
        <template v-if="activeTab !== 'archived'" #filters>
          <select v-model="filterVerified" class="filter-select" :class="{ 'is-active': filterVerified }" aria-label="Vérification">
            <option value="">Vérifiés et non vérifiés</option>
            <option value="true">Identité vérifiée</option>
            <option value="false">Non vérifiés</option>
          </select>
        </template>
      </TableToolbar>

      <TableGrid
        :table="table"
        :loading="pending"
        :row-label="nom"
        :empty-title="activeTab === 'archived' ? 'Aucun compte archivé' : 'Aucun utilisateur'"
        :empty-text="activeTab === 'archived' ? 'Les comptes archivés apparaîtront ici.' : 'Les inscriptions apparaîtront ici.'"
        empty-icon="ph:users-three"
        @row-click="openDetail"
      >
        <template #cell-user="{ row }">
          <div class="flex items-center gap-3 min-w-[180px]">
            <div class="w-9 h-9 rounded-full flex items-center justify-center font-bold overflow-hidden flex-shrink-0" :class="row.is_archived ? 'bg-warning-light text-warning-dark' : 'bg-primary-light text-primary'">
              <img v-if="row.avatar" :src="getMediaUrl(row.avatar)" alt="" class="w-full h-full object-cover">
              <span v-else>{{ nom(row).charAt(0).toUpperCase() }}</span>
            </div>
            <div class="min-w-0">
              <p class="font-semibold text-text truncate flex items-center gap-1.5">
                {{ nom(row) }}
                <span v-if="row.is_staff" class="text-[10px] font-bold text-primary bg-primary-light px-1.5 py-0.5 rounded-md">Admin</span>
                <span v-if="row.id === meId" class="text-[10px] font-bold text-ink bg-accent-light px-1.5 py-0.5 rounded-md">Vous</span>
              </p>
              <p class="text-xs text-textMuted flex items-center gap-1">
                <Icon name="ph:star-fill" class="w-3 h-3 text-accent" /> {{ row.rating != null ? row.rating : '–' }}
              </p>
            </div>
          </div>
        </template>
        <template #cell-contact="{ row }">
          <p class="font-medium text-text whitespace-nowrap">{{ row.phone }}</p>
          <p class="text-xs text-textMuted truncate max-w-[200px]">{{ row.email || '—' }}</p>
        </template>
        <template #cell-verified="{ row }">
          <TableBadge :tone="row.is_verified ? 'success' : 'warning'">{{ row.is_verified ? 'Vérifié' : 'Non vérifié' }}</TableBadge>
        </template>
        <template #cell-created="{ row }">
          <span class="text-textLight whitespace-nowrap">{{ formatDate(row.created_at) }}</span>
        </template>
        <template #cell-archived="{ row }">
          <p class="text-text whitespace-nowrap">{{ formatDate(row.archived_at) }}</p>
          <p class="text-xs text-textMuted">par {{ row.archived_by_name || '—' }}</p>
        </template>
        <template #cell-reason="{ row }">
          <span class="text-textLight line-clamp-2 max-w-[240px]" :title="row.archive_reason">{{ row.archive_reason || '—' }}</span>
        </template>
        <template #actions="{ row }">
          <button class="row-action" title="Voir la fiche" @click="openDetail(row)"><Icon name="ph:eye" class="w-5 h-5" /></button>
          <template v-if="activeTab !== 'archived'">
            <button class="row-action" title="Modifier" @click="openEditModal(row)"><Icon name="ph:pencil-simple" class="w-5 h-5" /></button>
            <button v-if="row.id !== meId" class="row-action row-action-warning" title="Archiver" @click="openArchiveModal(row)"><Icon name="ph:archive-box" class="w-5 h-5" /></button>
          </template>
          <template v-else>
            <button class="row-action" title="Restaurer" @click="openRestoreModal(row)"><Icon name="ph:arrow-counter-clockwise" class="w-5 h-5" /></button>
            <button class="row-action row-action-danger" title="Supprimer définitivement" @click="openDeleteModal(row)"><Icon name="ph:trash" class="w-5 h-5" /></button>
          </template>
        </template>
      </TableGrid>

      <TablePagination :table="table" />
    </div>

    <TableBulkBar :table="table" @export="exporter">
      <template v-if="activeTab === 'active'">
        <button class="bulk-btn bulk-btn-warning" @click="bulk = 'archive'"><Icon name="ph:archive-box" class="w-4 h-4" /> Archiver</button>
      </template>
      <template v-else-if="activeTab === 'archived'">
        <button class="bulk-btn" @click="bulk = 'restore'"><Icon name="ph:arrow-counter-clockwise" class="w-4 h-4" /> Restaurer</button>
        <button class="bulk-btn bulk-btn-danger" @click="bulk = 'delete'"><Icon name="ph:trash" class="w-4 h-4" /> Supprimer</button>
      </template>
    </TableBulkBar>

    <TableBulkModal
      :show="bulk === 'archive'"
      title="Archiver les comptes sélectionnés ?"
      description="Les comptes archivés ne peuvent plus se connecter. Vous pourrez les restaurer depuis l'onglet Archives."
      confirm-label="Archiver"
      tone="warning"
      icon="ph:archive-box"
      reason-label="Motif de l'archivage"
      reason-placeholder="Ex. : comptes en double, fraude signalée…"
      reason-required
      :rows="table.selectedRows.value"
      :item-label="nom"
      :skip="(u) => u.id === meId ? 'votre propre compte' : null"
      :action="(u, motif) => fetchApi(`/users/${u.id}/archive/`, { method: 'POST', body: { reason: motif } })"
      @close="bulk = null"
      @done="(r) => onBulkDone(r, 'archivé')"
    />
    <TableBulkModal
      :show="bulk === 'restore'"
      title="Restaurer les comptes sélectionnés ?"
      description="Les comptes restaurés peuvent de nouveau se connecter à l'application."
      confirm-label="Restaurer"
      icon="ph:arrow-counter-clockwise"
      :rows="table.selectedRows.value"
      :item-label="nom"
      :action="(u) => fetchApi(`/users/${u.id}/restore/`, { method: 'POST' })"
      @close="bulk = null"
      @done="(r) => onBulkDone(r, 'restauré')"
    />
    <TableBulkModal
      :show="bulk === 'delete'"
      title="Supprimer définitivement ces comptes ?"
      description="Cette action est irréversible : le compte et ses données disparaissent. Les comptes qui ont un historique de paiement restent archivés pour la comptabilité."
      confirm-label="Supprimer"
      tone="danger"
      icon="ph:trash"
      require-text="SUPPRIMER"
      :rows="table.selectedRows.value"
      :item-label="nom"
      :skip="(u) => u.id === meId ? 'votre propre compte' : null"
      :action="(u) => fetchApi(`/users/${u.id}/permanent-delete/`, { method: 'DELETE' })"
      @close="bulk = null"
      @done="(r) => onBulkDone(r, 'supprimé')"
    />

    <TableDrawer
      :show="!!detail"
      :title="detail ? nom(detail) : ''"
      :subtitle="detail?.phone"
      :image="detail?.avatar ? getMediaUrl(detail.avatar) : undefined"
      :initial="detail ? nom(detail).charAt(0).toUpperCase() : ''"
      :badges="detailBadges"
      :sections="detailSections"
      @close="detail = null"
    >
      <PositionUtilisateur v-if="detail" :user-id="String(detail.id)" />
      <template #actions>
        <template v-if="detail && !detail.is_archived">
          <button class="btn-secondary" @click="openEditModal(detail); detail = null"><Icon name="ph:pencil-simple" class="w-4 h-4" /> Modifier</button>
          <button v-if="detail.id !== meId" class="btn-secondary" @click="openArchiveModal(detail); detail = null"><Icon name="ph:archive-box" class="w-4 h-4" /> Archiver</button>
        </template>
        <template v-else-if="detail">
          <button class="btn-secondary" @click="openRestoreModal(detail); detail = null"><Icon name="ph:arrow-counter-clockwise" class="w-4 h-4" /> Restaurer</button>
          <button class="btn-danger" @click="openDeleteModal(detail); detail = null"><Icon name="ph:trash" class="w-4 h-4" /> Supprimer</button>
        </template>
      </template>
    </TableDrawer>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, reactive, watch } from 'vue'
import { useDataTable, type Column, type DrawerSection } from '~/composables/useDataTable'
import { useTableExport } from '~/composables/useTableExport'
import { formatDate } from '~/utils/tableExport'
import PositionUtilisateur from '~/components/users/PositionUtilisateur.vue'

const { fetchApi } = useApi()
const { fetchAll } = useFetchAll()
const { user: authUser } = useAuth()
const meId = computed(() => authUser.value?.id)

type Tab = 'active' | 'archived' | 'admins'
const TABS: { key: Tab; label: string; icon: string }[] = [
  { key: 'active', label: 'Utilisateurs actifs', icon: 'ph:users' },
  { key: 'archived', label: 'Archives', icon: 'ph:archive-box' },
  { key: 'admins', label: 'Administrateurs', icon: 'ph:shield-check' },
]

const activeTab = ref<Tab>('active')
const users = ref<any[]>([])
const pending = ref(true)
const filterVerified = ref('')
const bulk = ref<null | 'archive' | 'restore' | 'delete'>(null)
const detail = ref<any | null>(null)

const formModal = reactive({ show: false, user: null as any })
const archiveModal = reactive({ show: false, user: null as any })
const restoreModal = reactive({ show: false, user: null as any })
const deleteModal = reactive({ show: false, user: null as any })
const adminModal = reactive({ show: false, loading: false })
const adminForm = reactive({ full_name: '', email: '', phone: '' })

const toast = reactive({ show: false, type: 'success' as 'success' | 'error' | 'warning' | 'info', title: '', message: '' })
function showToast(type: typeof toast.type, title: string, message = '') {
  toast.type = type; toast.title = title; toast.message = message; toast.show = true
}

const nom = (u: any) => u?.full_name || u?.phone || 'Sans nom'

const subtitle = computed(() => {
  const n = users.value.length
  const [un, plusieurs] = activeTab.value === 'admins'
    ? ['administrateur', 'administrateurs']
    : activeTab.value === 'archived'
      ? ['compte archivé', 'comptes archivés']
      : ['utilisateur actif', 'utilisateurs actifs']
  return `${n.toLocaleString('fr-FR')} ${n > 1 ? plusieurs : un}`
})

// --- Tableau ---
const columns = computed<Column[]>(() => {
  const base: Column[] = [
    { key: 'user', label: 'Utilisateur', sortable: true, value: nom },
    { key: 'contact', label: 'Téléphone', sortable: true, value: (u) => u.phone },
    { key: 'email', label: 'E-mail', exportOnly: true, value: (u) => u.email },
  ]
  if (activeTab.value === 'archived') {
    return [
      ...base,
      { key: 'archived', label: 'Archivé le', sortable: true, value: (u) => u.archived_at, exportValue: (u) => formatDate(u.archived_at, true) },
      { key: 'archived_by', label: 'Archivé par', exportOnly: true, value: (u) => u.archived_by_name },
      { key: 'reason', label: 'Motif', value: (u) => u.archive_reason },
      { key: 'created', label: 'Inscription', sortable: true, value: (u) => u.created_at, exportValue: (u) => formatDate(u.created_at) },
      { key: 'id', label: 'Identifiant', exportOnly: true },
    ]
  }
  return [
    ...base,
    { key: 'verified', label: 'Identité', sortable: true, value: (u) => (u.is_verified ? 'Vérifiée' : 'Non vérifiée') },
    { key: 'created', label: 'Inscription', sortable: true, value: (u) => u.created_at, exportValue: (u) => formatDate(u.created_at) },
    { key: 'rating', label: 'Note', exportOnly: true, numeric: true, value: (u) => u.rating },
    { key: 'role', label: 'Rôle', exportOnly: true, value: (u) => (u.is_staff ? 'Administrateur' : 'Utilisateur') },
    { key: 'id', label: 'Identifiant', exportOnly: true },
  ]
})

const table = useDataTable({
  rows: users,
  columns,
  searchText: (u) => [u.full_name, u.phone, u.email, u.archive_reason],
  dateOf: (u) => (activeTab.value === 'archived' ? u.archived_at : u.created_at),
  filter: computed(() => (u: any) => activeTab.value === 'archived' || filterVerified.value === '' || String(!!u.is_verified) === filterVerified.value),
  defaultSort: { key: 'created', dir: 'desc' },
})

const exporter = useTableExport({
  title: () => TABS.find((t) => t.key === activeTab.value)!.label,
  table,
  periodName: () => (activeTab.value === 'archived' ? 'Archivage' : 'Inscription'),
  filters: () => [filterVerified.value && activeTab.value !== 'archived' && (filterVerified.value === 'true' ? 'Identité vérifiée' : 'Non vérifiés')],
  onBlocked: () => showToast('warning', 'Rapport bloqué', 'Autorisez les fenêtres pop-up pour ce site, puis réessayez.'),
})

// --- Fiche ---
const DOCUMENTS: Record<string, string> = { cgu: "Conditions d'utilisation", confidentialite: 'Confidentialité' }
const detailBadges = computed(() => {
  const u = detail.value
  if (!u) return []
  return [
    u.is_archived ? { label: 'Archivé', tone: 'warning' as const } : { label: u.is_active ? 'Actif' : 'Désactivé', tone: (u.is_active ? 'success' : 'danger') as const },
    { label: u.is_verified ? 'Identité vérifiée' : 'Non vérifié', tone: (u.is_verified ? 'info' : 'neutral') as const },
    ...(u.is_staff ? [{ label: 'Administrateur', tone: 'primary' as const }] : []),
  ]
})
const detailSections = computed<DrawerSection[]>(() => {
  const u = detail.value
  if (!u) return []
  const sections: DrawerSection[] = [
    { title: 'Compte', items: [
      { label: 'Nom', value: u.full_name || '' },
      { label: 'Téléphone', value: u.phone },
      { label: 'E-mail', value: u.email || '' },
      { label: 'Inscription', value: formatDate(u.created_at, true) },
      { label: 'Date de naissance', value: u.date_of_birth ? formatDate(u.date_of_birth) : 'Pas encore renseignée', tone: u.date_of_birth ? undefined : ('warning' as const) },
      { label: 'Note moyenne', value: u.rating != null ? `${u.rating} / 5` : '' },
    ] },
  ]
  if (u.is_archived) {
    sections.push({ title: 'Archivage', items: [
      { label: 'Archivé le', value: formatDate(u.archived_at, true) },
      { label: 'Par', value: u.archived_by_name || '' },
      { label: 'Motif', value: u.archive_reason || '' },
    ] })
  }
  if (Array.isArray(u.legal_consents)) {
    sections.push({ title: 'Documents légaux acceptés', items: u.legal_consents.length
      ? u.legal_consents.map((c: any) => ({
          label: DOCUMENTS[c.document] || c.document,
          value: c.a_jour === false ? `ancienne version, le ${formatDate(c.accepted_at, true)}` : `le ${formatDate(c.accepted_at, true)}`,
          tone: (c.a_jour === false ? 'warning' : 'success') as 'warning' | 'success',
        }))
      : [{ label: 'Statut', value: 'Pas encore acceptés', tone: 'warning' as const }] })
  }
  sections.push({ title: 'Référence', items: [{ label: 'Identifiant', value: u.id, mono: true }] })
  return sections
})

function openDetail(u: any) {
  detail.value = u
}

function onBulkDone({ succeeded, failed }: { succeeded: any[]; failed: any[] }, verbe: string) {
  table.removeRows(succeeded.map((u) => u.id))
  if (succeeded.length) {
    const n = succeeded.length
    showToast(failed.length ? 'warning' : 'success', `${n} compte${n > 1 ? 's' : ''} ${verbe}${n > 1 ? 's' : ''}`, failed.length ? `${failed.length} refusé${failed.length > 1 ? 's' : ''} : voir le détail.` : '')
  }
}

watch(activeTab, () => {
  table.clearSelection()
  table.resetFilters()
  filterVerified.value = ''
  detail.value = null
  fetchUsers()
})

// --- API ---
async function fetchUsers() {
  pending.value = true
  try {
    const endpoint = activeTab.value === 'archived' ? '/users/archived/' : activeTab.value === 'admins' ? '/users/?is_staff=true' : '/users/?is_staff=false'
    users.value = await fetchAll(endpoint)
  } catch {
    showToast('error', 'Erreur de chargement', 'Impossible de récupérer les utilisateurs.')
  } finally {
    pending.value = false
  }
}

function openCreateModal() {
  formModal.user = null
  formModal.show = true
}

function openAdminModal() {
  adminForm.full_name = ''
  adminForm.email = ''
  adminForm.phone = ''
  adminModal.show = true
}

async function submitAdmin() {
  adminModal.loading = true
  try {
    await fetchApi('/users/create-admin/', {
      method: 'POST',
      body: { full_name: adminForm.full_name, email: adminForm.email, phone: adminForm.phone },
    })
    showToast('success', 'Administrateur créé', `Le mot de passe a été envoyé à ${adminForm.email}.`)
    adminModal.show = false
    fetchUsers()
  } catch (error: any) {
    showToast('error', 'Erreur', error.data?.error || 'Impossible de créer l\'administrateur.')
  } finally {
    adminModal.loading = false
  }
}

function openEditModal(user: any) {
  formModal.user = user
  formModal.show = true
}

function openArchiveModal(user: any) {
  archiveModal.user = user
  archiveModal.show = true
}

async function confirmArchive(reason: string) {
  const user = archiveModal.user
  archiveModal.show = false
  try {
    await fetchApi(`/users/${user.id}/archive/`, { method: 'POST', body: { reason } })
    table.removeRows([user.id])
    showToast('success', 'Utilisateur archivé', `${nom(user)} a été archivé.`)
  } catch (e: any) {
    showToast('error', 'Archivage refusé', e?.data?.error || 'Une erreur est survenue lors de l\'archivage.')
  }
}

function openRestoreModal(user: any) {
  restoreModal.user = user
  restoreModal.show = true
}

async function confirmRestore() {
  const user = restoreModal.user
  restoreModal.show = false
  try {
    await fetchApi(`/users/${user.id}/restore/`, { method: 'POST' })
    table.removeRows([user.id])
    showToast('success', 'Utilisateur restauré', `${nom(user)} peut de nouveau se connecter.`)
  } catch {
    showToast('error', 'Erreur de restauration', 'Une erreur est survenue lors de la restauration.')
  }
}

function openDeleteModal(user: any) {
  deleteModal.user = user
  deleteModal.show = true
}

async function confirmPermanentDelete() {
  const user = deleteModal.user
  deleteModal.show = false
  try {
    await fetchApi(`/users/${user.id}/permanent-delete/`, { method: 'DELETE' })
    table.removeRows([user.id])
    showToast('success', 'Utilisateur supprimé', `${nom(user)} a été supprimé définitivement.`)
  } catch (e: any) {
    showToast('error', 'Suppression refusée', e?.data?.error || 'Une erreur est survenue lors de la suppression définitive.')
  }
}

function onSaved(savedUser: any) {
  const idx = users.value.findIndex((u) => u.id === savedUser.id)
  if (idx !== -1) {
    users.value.splice(idx, 1, savedUser)
    showToast('success', 'Utilisateur mis à jour', `${nom(savedUser)} a été modifié.`)
  } else {
    users.value.unshift(savedUser)
    showToast('success', 'Utilisateur créé', `${nom(savedUser)} a été ajouté.`)
  }
  formModal.show = false
}

onMounted(fetchUsers)
</script>
