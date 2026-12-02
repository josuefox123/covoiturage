<!--
==========================================================
Fichier :
index.vue (tickets de support)

Description :
Messages envoyés au support (formulaire de contact) : recherche (numéro,
nom, e-mail, sujet, message), catégorie, statut, période, tri, sélection,
changement de statut en groupe, rapport Excel / PDF. Un clic ouvre le ticket
pour le lire, changer son statut et répondre par e-mail.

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
        <h1 class="text-2xl sm:text-3xl text-text">Tickets de support</h1>
        <p class="text-sm text-textMuted mt-0.5">{{ sousTitre }}</p>
      </div>
    </div>

    <div class="bg-card rounded-card shadow-card overflow-hidden">
      <TableToolbar
        :table="table"
        search-placeholder="Numéro, nom, e-mail, sujet…"
        period-label="Date de réception"
        :loading="loading"
        @export="exporter"
        @refresh="fetchTickets"
      >
        <template #filters>
          <select v-model="filterStatus" class="filter-select" :class="{ 'is-active': filterStatus !== 'all' }" aria-label="Statut">
            <option value="all">Tous les statuts</option>
            <option v-for="(s, key) in STATUTS" :key="key" :value="key">{{ s.label }}</option>
          </select>
          <select v-model="filterCategory" class="filter-select" :class="{ 'is-active': filterCategory !== 'all' }" aria-label="Catégorie">
            <option value="all">Toutes les catégories</option>
            <option v-for="(libelle, key) in CATEGORIES" :key="key" :value="key">{{ libelle }}</option>
          </select>
        </template>
      </TableToolbar>

      <TableGrid
        :table="table"
        :loading="loading"
        :row-label="(t) => t.subject"
        empty-title="Aucun ticket"
        empty-text="Les messages envoyés au support apparaîtront ici."
        empty-icon="ph:ticket"
        @row-click="openTicket"
      >
        <template #cell-number="{ row }">
          <span class="font-mono text-xs font-semibold text-primary">{{ row.ticket_number || '—' }}</span>
        </template>
        <template #cell-sender="{ row }">
          <p class="font-medium text-text truncate max-w-[180px]">{{ row.name }}</p>
          <p class="text-xs text-textMuted truncate max-w-[180px]">{{ row.email }}</p>
        </template>
        <template #cell-category="{ row }">
          <span class="text-xs font-semibold px-2.5 py-1 rounded-full bg-background border border-border text-textLight whitespace-nowrap">{{ CATEGORIES[row.category] || row.category }}</span>
        </template>
        <template #cell-subject="{ row }">
          <p class="text-text truncate max-w-[260px]" :title="row.subject">{{ row.subject }}</p>
          <p class="text-xs text-textMuted truncate max-w-[260px]">{{ row.message }}</p>
        </template>
        <template #cell-date="{ row }">
          <p class="text-text whitespace-nowrap">{{ formatDate(row.created_at) }}</p>
          <p class="text-xs text-textMuted">{{ heure(row.created_at) }}</p>
        </template>
        <template #cell-status="{ row }">
          <TableBadge :tone="statut(row).tone">{{ statut(row).label }}</TableBadge>
        </template>
        <template #actions="{ row }">
          <button class="row-action" title="Lire et répondre" @click="openTicket(row)"><Icon name="ph:chat-teardrop-text" class="w-5 h-5" /></button>
        </template>
      </TableGrid>

      <TablePagination :table="table" />
    </div>
    <div class="h-20"></div>

    <TableBulkBar :table="table" @export="exporter">
      <button class="bulk-btn" @click="statutGroupe = 'in_progress'"><Icon name="ph:hourglass-medium" class="w-4 h-4" /> En cours</button>
      <button class="bulk-btn" @click="statutGroupe = 'resolved'"><Icon name="ph:check-circle" class="w-4 h-4" /> Traités</button>
    </TableBulkBar>

    <TableBulkModal
      :show="!!statutGroupe"
      :title="statutGroupe === 'resolved' ? 'Marquer les tickets sélectionnés comme traités ?' : 'Passer les tickets sélectionnés « en cours » ?'"
      description="Le statut change seulement dans le dashboard : aucun e-mail n'est envoyé."
      :confirm-label="statutGroupe === 'resolved' ? 'Marquer traités' : 'Passer en cours'"
      tone="primary"
      icon="ph:tag"
      :rows="table.selectedRows.value"
      :item-label="(t) => `${t.ticket_number || ''} ${t.subject}`.trim()"
      :skip="(t) => (t.status === statutGroupe ? 'Déjà dans ce statut.' : null)"
      :action="(t) => fetchApi(`/support-tickets/${t.id}/`, { method: 'PATCH', body: { status: statutGroupe } })"
      @close="statutGroupe = null"
      @done="apresStatut"
    />

    <!-- Ticket : lecture et réponse -->
    <Teleport to="body">
      <div v-if="activeTicket" class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm" @click.self="closeTicket">
        <div class="bg-card w-full max-w-2xl rounded-2xl border border-border shadow-2xl overflow-hidden flex flex-col max-h-[90vh]" role="dialog" :aria-label="`Ticket ${activeTicket.ticket_number || ''}`">
          <div class="px-6 py-4 border-b border-border flex items-center justify-between bg-background/60">
            <div class="flex items-center gap-2 min-w-0">
              <span class="font-mono text-sm font-bold text-primary">{{ activeTicket.ticket_number }}</span>
              <span class="text-textMuted">·</span>
              <span class="text-sm font-semibold truncate">{{ CATEGORIES[activeTicket.category] || activeTicket.category }}</span>
            </div>
            <button class="p-1.5 hover:bg-background rounded-lg transition-colors" title="Fermer" @click="closeTicket">
              <Icon name="ph:x" class="w-5 h-5 text-textLight" />
            </button>
          </div>

          <div class="p-6 space-y-5 overflow-y-auto flex-1">
            <div class="grid grid-cols-2 gap-4 text-sm rounded-2xl border border-border p-4">
              <div>
                <span class="text-textMuted text-xs block mb-0.5">Expéditeur</span>
                <span class="font-medium text-text block">{{ activeTicket.name }}</span>
                <a :href="`mailto:${activeTicket.email}`" class="text-primary text-xs hover:underline">{{ activeTicket.email }}</a>
              </div>
              <div>
                <span class="text-textMuted text-xs block mb-0.5">Reçu le</span>
                <span class="text-text block">{{ formatDate(activeTicket.created_at, true) }}</span>
              </div>
            </div>

            <div>
              <h4 class="text-xs font-semibold text-textMuted mb-1">Sujet</h4>
              <p class="text-base font-bold text-text">{{ activeTicket.subject }}</p>
            </div>
            <div>
              <h4 class="text-xs font-semibold text-textMuted mb-1">Message</h4>
              <div class="rounded-2xl border border-border bg-background p-4 text-sm text-text whitespace-pre-wrap leading-relaxed">{{ activeTicket.message }}</div>
            </div>

            <div class="space-y-3 pt-1">
              <div class="flex items-center justify-between gap-3">
                <label for="reponse-ticket" class="text-xs font-semibold text-textMuted">Répondre par e-mail</label>
                <label class="flex items-center gap-2 text-xs text-textMuted">
                  Statut
                  <select v-model="activeTicket.status" class="filter-select !h-8 text-xs" @change="updateStatus(activeTicket.id, activeTicket.status)">
                    <option v-for="(s, key) in STATUTS" :key="key" :value="key">{{ s.label }}</option>
                  </select>
                </label>
              </div>
              <textarea
                id="reponse-ticket"
                v-model="replyText"
                rows="5"
                placeholder="Votre réponse : elle sera envoyée par e-mail et le ticket passera en « Traité »."
                class="w-full p-4 border border-border rounded-xl bg-background text-sm text-text focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                :disabled="sendingReply"
              ></textarea>
            </div>
          </div>

          <div class="px-6 py-4 border-t border-border flex items-center justify-end gap-3 bg-background/60">
            <button class="btn-secondary" :disabled="sendingReply" @click="closeTicket">Fermer</button>
            <button class="btn-primary" :disabled="sendingReply || !replyText.trim()" @click="sendReply">
              <Icon :name="sendingReply ? 'ph:spinner' : 'ph:paper-plane-right'" class="w-4 h-4" :class="{ 'animate-spin': sendingReply }" />
              Envoyer la réponse
            </button>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted } from 'vue'
import { useDataTable, type Column } from '~/composables/useDataTable'
import { useTableExport } from '~/composables/useTableExport'
import { formatDate } from '~/utils/tableExport'

definePageMeta({ layout: 'default' })
useHead({ title: 'Tickets de support' })

const { fetchApi } = useApi()
const { fetchAll } = useFetchAll()

const tickets = ref<any[]>([])
const loading = ref(true)
const filterCategory = ref('all')
const filterStatus = ref('all')
const activeTicket = ref<any | null>(null)
const replyText = ref('')
const sendingReply = ref(false)
const statutGroupe = ref<'in_progress' | 'resolved' | null>(null)
const toast = reactive({ show: false, type: 'success' as any, title: '', message: '' })

function showToast(type: string, title: string, msg = '') {
  toast.type = type; toast.title = title; toast.message = msg; toast.show = true
}

const CATEGORIES: Record<string, string> = {
  problem_ride: 'Problème de trajet',
  problem_parcel: 'Problème de colis',
  payment: 'Paiement',
  account: 'Compte',
  driver: 'Conducteur',
  suggestion: 'Suggestion',
  other: 'Autre',
}
const STATUTS: Record<string, { label: string; tone: any }> = {
  new: { label: 'Nouveau', tone: 'primary' },
  in_progress: { label: 'En cours', tone: 'warning' },
  resolved: { label: 'Traité', tone: 'success' },
}
const statut = (t: any) => STATUTS[t.status] || { label: t.status, tone: 'neutral' }
const heure = (d: string) => (d ? new Date(d).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : '')

const columns: Column[] = [
  { key: 'number', label: 'Numéro', sortable: true, value: (t) => t.ticket_number },
  { key: 'sender', label: 'Expéditeur', sortable: true, value: (t) => t.name },
  { key: 'email', label: 'E-mail', exportOnly: true, value: (t) => t.email },
  { key: 'category', label: 'Catégorie', sortable: true, value: (t) => CATEGORIES[t.category] || t.category },
  { key: 'subject', label: 'Sujet', sortable: true, value: (t) => t.subject },
  { key: 'message', label: 'Message', exportOnly: true, value: (t) => t.message },
  { key: 'date', label: 'Reçu le', sortable: true, value: (t) => t.created_at, exportValue: (t) => formatDate(t.created_at, true) },
  { key: 'status', label: 'Statut', sortable: true, value: (t) => statut(t).label },
]

const table = useDataTable({
  rows: tickets,
  columns,
  searchText: (t) => [t.ticket_number, t.name, t.email, t.subject, t.message],
  dateOf: (t) => t.created_at,
  filter: computed(() => (t: any) =>
    (filterStatus.value === 'all' || t.status === filterStatus.value)
    && (filterCategory.value === 'all' || t.category === filterCategory.value)),
  defaultSort: { key: 'date', dir: 'desc' },
})

const sousTitre = computed(() => {
  const n = tickets.value.length
  const nouveaux = tickets.value.filter((t) => t.status === 'new').length
  return `${n.toLocaleString('fr-FR')} ticket${n > 1 ? 's' : ''}${nouveaux ? ` · ${nouveaux} nouveau${nouveaux > 1 ? 'x' : ''}` : ''}`
})

const exporter = useTableExport({
  title: 'Tickets de support',
  table,
  periodName: 'Réception',
  filters: () => [
    filterStatus.value !== 'all' && `Statut : ${STATUTS[filterStatus.value]?.label}`,
    filterCategory.value !== 'all' && `Catégorie : ${CATEGORIES[filterCategory.value]}`,
  ],
  totals: (rows) => [`${rows.length} ticket${rows.length > 1 ? 's' : ''}`, `${rows.filter((t) => t.status !== 'resolved').length} à traiter`],
  onBlocked: () => showToast('warning', 'Rapport bloqué', 'Autorisez les fenêtres pop-up pour ce site, puis réessayez.'),
})

function apresStatut({ succeeded, failed }: { succeeded: any[]; failed: any[] }) {
  if (succeeded.length) {
    const n = succeeded.length
    showToast(failed.length ? 'warning' : 'success', `${n} ticket${n > 1 ? 's' : ''} mis à jour`, failed.length ? `${failed.length} non modifié${failed.length > 1 ? 's' : ''}.` : '')
  }
  table.clearSelection()
  fetchTickets()
}

function openTicket(ticket: any) {
  activeTicket.value = JSON.parse(JSON.stringify(ticket))
  replyText.value = ''
}
function closeTicket() {
  activeTicket.value = null
  replyText.value = ''
}

async function updateStatus(id: string, nouveau: string) {
  try {
    await fetchApi(`/support-tickets/${id}/`, { method: 'PATCH', body: { status: nouveau } })
    const t = tickets.value.find((x) => x.id === id)
    if (t) t.status = nouveau
    showToast('success', 'Statut mis à jour', STATUTS[nouveau]?.label)
  } catch (e: any) {
    showToast('error', 'Statut non modifié', e?.data?.detail || 'Réessayez dans un instant.')
  }
}

async function sendReply() {
  if (!activeTicket.value || !replyText.value.trim()) return
  sendingReply.value = true
  try {
    await fetchApi(`/support-tickets/${activeTicket.value.id}/reply/`, { method: 'POST', body: { message: replyText.value.trim() } })
    showToast('success', 'Réponse envoyée', `E-mail envoyé à ${activeTicket.value.email}.`)
    closeTicket()
    await fetchTickets()
  } catch (e: any) {
    showToast('error', 'Réponse non envoyée', e?.data?.error || e?.data?.detail || "L'e-mail n'a pas pu partir.")
  } finally {
    sendingReply.value = false
  }
}

async function fetchTickets() {
  loading.value = true
  try {
    tickets.value = await fetchAll('/support-tickets/')
  } catch {
    showToast('error', 'Erreur', 'Impossible de charger les tickets.')
  } finally {
    loading.value = false
  }
}

onMounted(fetchTickets)
</script>
