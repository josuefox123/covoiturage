<!--
==========================================================
Fichier :
index.vue (notifications)

Description :
Notifications envoyées aux utilisateurs : envoi (à une personne ou à tous),
liste complète avec recherche (titre, message, destinataire), type (globale
ou privée), lecture, période d'envoi, tri, sélection, suppression en groupe,
rapport Excel / PDF et fiche détaillée.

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
        <h1 class="text-2xl sm:text-3xl text-text">Notifications</h1>
        <p class="text-sm text-textMuted mt-0.5">{{ sousTitre }}</p>
      </div>
      <button class="btn-primary self-start sm:self-auto" @click="openModal">
        <Icon name="ph:paper-plane-right-bold" class="w-4 h-4" /> Envoyer une notification
      </button>
    </div>

    <div class="bg-card rounded-card shadow-card overflow-hidden">
      <TableToolbar
        :table="table"
        search-placeholder="Titre, message, destinataire…"
        period-label="Date d'envoi"
        :loading="pending"
        @export="exporter"
        @refresh="fetchData"
      >
        <template #filters>
          <select v-model="typeFilter" class="filter-select" :class="{ 'is-active': typeFilter !== 'all' }" aria-label="Type">
            <option value="all">Globales et privées</option>
            <option value="global">Globales (tous)</option>
            <option value="private">Privées</option>
          </select>
          <select v-model="readFilter" class="filter-select" :class="{ 'is-active': readFilter !== 'all' }" aria-label="Lecture">
            <option value="all">Lues et non lues</option>
            <option value="read">Lues</option>
            <option value="unread">Non lues</option>
          </select>
        </template>
      </TableToolbar>

      <TableGrid
        :table="table"
        :loading="pending"
        :row-label="(n) => n.title"
        empty-title="Aucune notification"
        empty-text="Les notifications envoyées apparaîtront ici."
        empty-icon="ph:bell-slash"
        @row-click="(n) => (detail = n)"
      >
        <template #cell-date="{ row }">
          <p class="text-text whitespace-nowrap">{{ formatDate(row.created_at) }}</p>
          <p class="text-xs text-textMuted">{{ timeAgo(row.created_at) }}</p>
        </template>
        <template #cell-recipient="{ row }">
          <span class="inline-flex items-center gap-2 min-w-0">
            <Icon :name="row.user ? 'ph:user' : 'ph:users-three'" class="w-4 h-4 shrink-0" :class="row.user ? 'text-primary' : 'text-secondary'" />
            <span class="truncate max-w-[180px]" :class="row.user ? 'text-text' : 'font-semibold text-secondary'">{{ destinataire(row) }}</span>
          </span>
        </template>
        <template #cell-content="{ row }">
          <p class="font-semibold text-text truncate max-w-[320px]">{{ row.title }}</p>
          <p class="text-xs text-textMuted truncate max-w-[320px]" :title="row.message">{{ row.message }}</p>
        </template>
        <template #cell-read="{ row }">
          <TableBadge :tone="row.is_read ? 'success' : 'warning'">{{ row.is_read ? 'Lue' : 'Non lue' }}</TableBadge>
        </template>
        <template #actions="{ row }">
          <button class="row-action row-action-danger" title="Supprimer" @click="ouvrirSuppression([row])"><Icon name="ph:trash" class="w-5 h-5" /></button>
        </template>
      </TableGrid>

      <TablePagination :table="table" />
    </div>
    <div class="h-20"></div>

    <TableBulkBar :table="table" @export="exporter">
      <button class="bulk-btn bulk-btn-danger" @click="ouvrirSuppression(table.selectedRows.value)"><Icon name="ph:trash" class="w-4 h-4" /> Supprimer</button>
    </TableBulkBar>

    <TableBulkModal
      :show="suppression.length > 0"
      :title="suppression.length > 1 ? 'Supprimer les notifications sélectionnées ?' : 'Supprimer cette notification ?'"
      description="Elles disparaissent de l'application des destinataires. Cette action est définitive."
      confirm-label="Supprimer"
      tone="danger"
      icon="ph:trash"
      :require-text="suppression.length > 1 ? 'SUPPRIMER' : ''"
      :rows="suppression"
      :item-label="(n) => n.title"
      :action="(n) => fetchApi(`/notifications/${n.id}/`, { method: 'DELETE' })"
      @close="suppression = []"
      @done="apresSuppression"
    />

    <TableDrawer
      :show="!!detail"
      :title="detail?.title || ''"
      :subtitle="detail ? `Envoyée le ${formatDate(detail.created_at, true)}` : ''"
      icon="ph:bell-ringing-fill"
      :badges="detail ? [{ label: detail.user ? 'Privée' : 'Globale', tone: detail.user ? 'primary' : 'info' }, { label: detail.is_read ? 'Lue' : 'Non lue', tone: detail.is_read ? 'success' : 'warning' }] : []"
      :sections="detailSections"
      @close="detail = null"
    >
      <div v-if="detail">
        <h3 class="text-xs font-semibold text-textMuted mb-2">Message</h3>
        <p class="rounded-2xl border border-border p-4 text-sm text-text whitespace-pre-wrap leading-relaxed">{{ detail.message }}</p>
      </div>
      <template v-if="detail" #actions>
        <button class="btn-danger" @click="ouvrirSuppression([detail]); detail = null"><Icon name="ph:trash" class="w-4 h-4" /> Supprimer</button>
      </template>
    </TableDrawer>

    <!-- Envoi d'une notification -->
    <Teleport to="body">
      <div v-if="isModalOpen" class="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" @click.self="closeModal">
        <div class="bg-card rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden border border-border" role="dialog" aria-label="Nouvelle notification">
          <div class="p-6 border-b border-border flex justify-between items-center bg-background/50">
            <div class="flex items-center gap-3">
              <div class="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center text-primary">
                <Icon name="ph:paper-plane-right" class="w-5 h-5" />
              </div>
              <h2 class="text-xl font-bold text-text">Nouvelle notification</h2>
            </div>
            <button class="p-2 text-textLight hover:bg-border/50 rounded-xl transition-colors" title="Fermer" @click="closeModal">
              <Icon name="ph:x" class="w-5 h-5" />
            </button>
          </div>

          <div class="p-6 space-y-5">
            <div>
              <label class="block text-sm font-semibold text-text mb-2">Destinataire</label>
              <input
                v-model="rechercheDestinataire"
                type="search"
                placeholder="Chercher une personne (nom, téléphone)…"
                class="w-full mb-2 px-4 py-2.5 border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/20 bg-background text-sm"
              >
              <select v-model="form.user" class="w-full px-4 py-3 border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/20 bg-background text-text">
                <option :value="null">Tous les utilisateurs ({{ users.length.toLocaleString('fr-FR') }})</option>
                <option v-for="u in destinatairesProposes" :key="u.id" :value="u.id">{{ u.full_name || 'Sans nom' }} · {{ u.phone }}</option>
              </select>
            </div>
            <div>
              <label class="block text-sm font-semibold text-text mb-2">Titre <span class="text-error">*</span></label>
              <input v-model="form.title" type="text" maxlength="120" placeholder="Ex. : Nouvelle fonctionnalité, offre spéciale…" class="w-full px-4 py-3 border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/20 bg-background text-text">
            </div>
            <div>
              <label class="block text-sm font-semibold text-text mb-2">Message <span class="text-error">*</span></label>
              <textarea v-model="form.message" rows="4" placeholder="Ce que la personne lira dans l'application…" class="w-full px-4 py-3 border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/20 bg-background text-text resize-none"></textarea>
            </div>
          </div>

          <div class="p-6 border-t border-border flex justify-end gap-3 bg-background/50">
            <button class="btn-secondary" @click="closeModal">Annuler</button>
            <button class="btn-primary" :disabled="isSending" @click="submitNotification">
              <Icon :name="isSending ? 'ph:spinner' : 'ph:paper-plane-right'" class="w-4 h-4" :class="{ 'animate-spin': isSending }" />
              Envoyer
            </button>
          </div>
        </div>
      </div>
    </Teleport>

    <AlertModal
      :show="showConfirm"
      title="Confirmer l'envoi"
      :message="confirmMessage"
      type="warning"
      confirm-text="Oui, envoyer"
      cancel-text="Annuler"
      :show-cancel="true"
      @confirm="handleConfirmSend"
      @close="showConfirm = false"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted } from 'vue'
import { useDataTable, type Column, type DrawerSection } from '~/composables/useDataTable'
import { useTableExport } from '~/composables/useTableExport'
import { formatDate } from '~/utils/tableExport'

useHead({ title: 'Notifications' })

const { fetchApi } = useApi()
const { fetchAll } = useFetchAll()

const notifications = ref<any[]>([])
const users = ref<any[]>([])
const pending = ref(true)
const typeFilter = ref('all')
const readFilter = ref('all')
const detail = ref<any | null>(null)
const suppression = ref<any[]>([])
const toast = reactive({ show: false, type: 'success' as any, title: '', message: '' })

function showToast(type: string, title: string, msg = '') {
  toast.type = type; toast.title = title; toast.message = msg; toast.show = true
}

const usersParId = computed(() => new Map(users.value.map((u) => [String(u.id), u])))
function destinataire(n: any) {
  if (!n.user) return 'Tous les utilisateurs'
  const u = n.user_details || usersParId.value.get(String(n.user))
  return u?.full_name || u?.phone || u?.email || 'Utilisateur supprimé'
}
const timeAgo = (d: string) => {
  if (!d) return ''
  const minutes = Math.floor((Date.now() - new Date(d).getTime()) / 60000)
  if (minutes < 1) return "À l'instant"
  if (minutes < 60) return `Il y a ${minutes} min`
  const heures = Math.floor(minutes / 60)
  if (heures < 24) return `Il y a ${heures} h`
  const jours = Math.floor(heures / 24)
  return jours === 1 ? 'Hier' : `Il y a ${jours} jours`
}

const columns: Column[] = [
  { key: 'date', label: 'Envoyée le', sortable: true, value: (n) => n.created_at, exportValue: (n) => formatDate(n.created_at, true) },
  { key: 'recipient', label: 'Destinataire', sortable: true, value: destinataire },
  { key: 'content', label: 'Notification', sortable: true, value: (n) => n.title },
  { key: 'message', label: 'Message', exportOnly: true, value: (n) => n.message },
  { key: 'read', label: 'Lecture', sortable: true, value: (n) => (n.is_read ? 'Lue' : 'Non lue') },
]

const table = useDataTable({
  rows: notifications,
  columns,
  searchText: (n) => [n.title, n.message, destinataire(n)],
  dateOf: (n) => n.created_at,
  filter: computed(() => (n: any) =>
    (typeFilter.value === 'all' || (typeFilter.value === 'global' ? !n.user : !!n.user))
    && (readFilter.value === 'all' || (readFilter.value === 'read' ? n.is_read : !n.is_read))),
  defaultSort: { key: 'date', dir: 'desc' },
})

const sousTitre = computed(() => {
  const n = notifications.value.length
  const nonLues = notifications.value.filter((x) => !x.is_read).length
  return `${n.toLocaleString('fr-FR')} notification${n > 1 ? 's' : ''} · ${nonLues.toLocaleString('fr-FR')} non lue${nonLues > 1 ? 's' : ''}`
})

const exporter = useTableExport({
  title: 'Notifications',
  table,
  periodName: 'Envoi',
  filters: () => [
    typeFilter.value !== 'all' && `Type : ${typeFilter.value === 'global' ? 'globales' : 'privées'}`,
    readFilter.value !== 'all' && (readFilter.value === 'read' ? 'Lues' : 'Non lues'),
  ],
  totals: (rows) => [`${rows.length} notification${rows.length > 1 ? 's' : ''}`, `${rows.filter((n) => n.is_read).length} lue${rows.filter((n) => n.is_read).length > 1 ? 's' : ''}`],
  onBlocked: () => showToast('warning', 'Rapport bloqué', 'Autorisez les fenêtres pop-up pour ce site, puis réessayez.'),
})

const detailSections = computed<DrawerSection[]>(() => {
  const n = detail.value
  if (!n) return []
  const u = n.user ? (n.user_details || usersParId.value.get(String(n.user))) : null
  return [
    { title: 'Envoi', items: [
      { label: 'Destinataire', value: destinataire(n), strong: true },
      { label: 'Téléphone', value: u?.phone },
      { label: 'Envoyée le', value: formatDate(n.created_at, true) },
      { label: 'Lecture', value: n.is_read ? 'Lue' : 'Non lue', tone: n.is_read ? 'success' : 'warning' },
    ] },
  ]
})

function ouvrirSuppression(rows: any[]) {
  suppression.value = [...rows]
}

function apresSuppression({ succeeded, failed }: { succeeded: any[]; failed: any[] }) {
  table.removeRows(succeeded.map((n) => String(n.id)))
  if (succeeded.length) {
    const n = succeeded.length
    showToast(failed.length ? 'warning' : 'success', `${n} notification${n > 1 ? 's' : ''} supprimée${n > 1 ? 's' : ''}`, failed.length ? `${failed.length} non supprimée${failed.length > 1 ? 's' : ''}.` : '')
  }
}

// ── Envoi ─────────────────────────────────────────────────────────────────
const isModalOpen = ref(false)
const isSending = ref(false)
const showConfirm = ref(false)
const confirmMessage = ref('')
const rechercheDestinataire = ref('')
const form = ref<{ user: string | null; title: string; message: string }>({ user: null, title: '', message: '' })

const destinatairesProposes = computed(() => {
  const q = rechercheDestinataire.value.trim().toLowerCase()
  const tries = [...users.value].sort((a, b) => String(a.full_name || a.phone).localeCompare(String(b.full_name || b.phone), 'fr'))
  if (!q) return tries.slice(0, 300)
  return tries.filter((u) => `${u.full_name || ''} ${u.phone || ''} ${u.email || ''}`.toLowerCase().includes(q)).slice(0, 300)
})

function openModal() {
  form.value = { user: null, title: '', message: '' }
  rechercheDestinataire.value = ''
  isModalOpen.value = true
}
function closeModal() {
  isModalOpen.value = false
}

function submitNotification() {
  if (!form.value.title.trim()) return showToast('error', 'Titre manquant', 'Saisissez un titre.')
  if (!form.value.message.trim()) return showToast('error', 'Message manquant', 'Saisissez un message.')
  const u = form.value.user ? usersParId.value.get(String(form.value.user)) : null
  confirmMessage.value = u
    ? `Envoyer cette notification à ${u.full_name || u.phone} ?`
    : `Envoyer cette notification à TOUS les utilisateurs (${users.value.length.toLocaleString('fr-FR')}) ?`
  showConfirm.value = true
}

async function handleConfirmSend() {
  showConfirm.value = false
  isSending.value = true
  try {
    await fetchApi('/notifications/', { method: 'POST', body: { ...form.value, title: form.value.title.trim(), message: form.value.message.trim() } })
    showToast('success', 'Notification envoyée')
    closeModal()
    await fetchData()
  } catch (err: any) {
    showToast('error', "Échec de l'envoi", err?.data?.detail || err?.data?.error || "Une erreur est survenue pendant l'envoi.")
  } finally {
    isSending.value = false
  }
}

async function fetchData() {
  pending.value = true
  try {
    const [n, u] = await Promise.all([fetchAll('/notifications/'), fetchAll('/users/')])
    notifications.value = n
    users.value = u
  } catch {
    showToast('error', 'Erreur', 'Impossible de charger les notifications.')
  } finally {
    pending.value = false
  }
}

onMounted(fetchData)
</script>
