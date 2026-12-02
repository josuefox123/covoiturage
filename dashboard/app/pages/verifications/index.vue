<!--
==========================================================
Fichier :
index.vue (vérifications d'identité)

Description :
Demandes de vérification d'identité (pièce d'identité + selfie) : recherche
(nom, téléphone, e-mail), statut, période de soumission, tri, sélection,
rapport Excel / PDF. Un clic ouvre la fiche avec les documents, où l'on
approuve ou rejette. En groupe : rejet seulement (motif envoyé à chacun) —
une approbation se fait toujours après avoir regardé les documents.
Actualisation automatique toutes les 30 secondes.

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
        <h1 class="text-2xl sm:text-3xl text-text">Vérifications d'identité</h1>
        <p class="text-sm text-textMuted mt-0.5">{{ sousTitre }}</p>
      </div>
      <button v-if="enAttente.length" class="btn-primary self-start sm:self-auto" @click="examinerSuivante">
        <Icon name="ph:identification-card-bold" class="w-4 h-4" /> Examiner la plus ancienne
      </button>
    </div>

    <div class="bg-card rounded-card shadow-card overflow-hidden">
      <TableToolbar
        :table="table"
        search-placeholder="Nom, téléphone, e-mail…"
        period-label="Date de soumission"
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
        :loading="pending && !requests.length"
        :row-label="(r) => nom(r)"
        empty-title="Aucune demande de vérification"
        empty-text="Les demandes envoyées depuis l'application apparaîtront ici."
        empty-icon="ph:identification-card"
        @row-click="(r) => navigateTo(`/verifications/${r.id}`)"
      >
        <template #cell-user="{ row }">
          <div class="flex items-center gap-3 min-w-0">
            <img v-if="row.user_details?.avatar" :src="getMediaUrl(row.user_details.avatar)" alt="" class="w-9 h-9 rounded-full object-cover border border-border shrink-0">
            <span v-else class="w-9 h-9 rounded-full bg-primary-light text-primary font-bold flex items-center justify-center shrink-0">{{ nom(row).charAt(0).toUpperCase() }}</span>
            <div class="min-w-0">
              <p class="font-medium text-text truncate max-w-[200px]">{{ nom(row) }}</p>
              <p class="text-xs text-textMuted">{{ row.user_details?.phone }}</p>
            </div>
          </div>
        </template>
        <template #cell-date="{ row }">
          <p class="text-text whitespace-nowrap">{{ formatDate(row.created_at) }}</p>
          <p class="text-xs text-textMuted">{{ depuis(row) }}</p>
        </template>
        <template #cell-status="{ row }">
          <TableBadge :tone="statut(row).tone">{{ statut(row).label }}</TableBadge>
        </template>
        <template #actions="{ row }">
          <NuxtLink :to="`/verifications/${row.id}`" class="row-action" :title="row.status === 'pending' ? 'Examiner les documents' : 'Voir les documents'">
            <Icon name="ph:eye" class="w-5 h-5" />
          </NuxtLink>
        </template>
      </TableGrid>

      <TablePagination :table="table" />
    </div>
    <div class="h-20"></div>

    <TableBulkBar :table="table" @export="exporter">
      <button class="bulk-btn bulk-btn-danger" @click="rejetGroupe = true"><Icon name="ph:x-circle" class="w-4 h-4" /> Rejeter</button>
    </TableBulkBar>

    <TableBulkModal
      :show="rejetGroupe"
      title="Rejeter les demandes sélectionnées ?"
      description="Chaque personne reçoit une notification avec votre motif et peut renvoyer ses documents. Seules les demandes en attente sont concernées ; pour approuver, ouvrez chaque fiche et regardez les documents."
      confirm-label="Rejeter"
      tone="danger"
      icon="ph:x-circle"
      reason-label="Motif (envoyé à chaque personne)"
      reason-placeholder="Ex. : photo de la pièce d'identité illisible"
      :reason-required="true"
      :rows="table.selectedRows.value"
      :item-label="(r) => nom(r)"
      :skip="(r) => (r.status === 'pending' ? null : `Déjà ${statut(r).label.toLowerCase()}.`)"
      :action="(r, motif) => fetchApi(`/verifications/${r.id}/reject/`, { method: 'POST', body: { motif } })"
      @close="rejetGroupe = false"
      @done="apresRejet"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted, onBeforeUnmount } from 'vue'
import { useDataTable, type Column } from '~/composables/useDataTable'
import { useTableExport } from '~/composables/useTableExport'
import { formatDate } from '~/utils/tableExport'

useHead({ title: "Vérifications d'identité" })

const { fetchApi } = useApi()
const { fetchAll } = useFetchAll()

const requests = ref<any[]>([])
const pending = ref(true)
const statusFilter = ref('all')
const rejetGroupe = ref(false)
const toast = reactive({ show: false, type: 'success' as any, title: '', message: '' })
let minuterie: ReturnType<typeof setInterval> | null = null

function showToast(type: string, title: string, msg = '') {
  toast.type = type; toast.title = title; toast.message = msg; toast.show = true
}

const STATUTS: Record<string, { label: string; tone: any }> = {
  pending: { label: 'À examiner', tone: 'warning' },
  approved: { label: 'Approuvée', tone: 'success' },
  rejected: { label: 'Rejetée', tone: 'danger' },
}
const statut = (r: any) => STATUTS[r.status] || { label: r.status, tone: 'neutral' }
const nom = (r: any) => r.user_details?.full_name || r.user_details?.phone || 'Sans nom'
const depuis = (r: any) => {
  const jours = Math.floor((Date.now() - new Date(r.created_at).getTime()) / 86400000)
  if (jours <= 0) return "Aujourd'hui"
  return jours === 1 ? 'Il y a 1 jour' : `Il y a ${jours} jours`
}

const columns: Column[] = [
  { key: 'user', label: 'Utilisateur', sortable: true, value: nom },
  { key: 'phone', label: 'Téléphone', exportOnly: true, value: (r) => r.user_details?.phone },
  { key: 'email', label: 'E-mail', exportOnly: true, value: (r) => r.user_details?.email || '' },
  { key: 'date', label: 'Soumise le', sortable: true, value: (r) => r.created_at, exportValue: (r) => formatDate(r.created_at, true) },
  { key: 'status', label: 'Statut', sortable: true, value: (r) => statut(r).label },
  { key: 'updated', label: 'Dernière décision', exportOnly: true, value: (r) => (r.status !== 'pending' && r.updated_at ? formatDate(r.updated_at, true) : '') },
]

const table = useDataTable({
  rows: requests,
  columns,
  searchText: (r) => [nom(r), r.user_details?.phone, r.user_details?.email],
  dateOf: (r) => r.created_at,
  filter: computed(() => (r: any) => statusFilter.value === 'all' || r.status === statusFilter.value),
  defaultSort: { key: 'date', dir: 'desc' },
})

const enAttente = computed(() => requests.value.filter((r) => r.status === 'pending'))
const sousTitre = computed(() => {
  const n = requests.value.length
  const a = enAttente.value.length
  return `${n.toLocaleString('fr-FR')} demande${n > 1 ? 's' : ''}${a ? ` · ${a} à examiner` : ' · aucune en attente'}`
})

/** Ouvre la demande en attente la plus ancienne (premier arrivé, premier servi). */
function examinerSuivante() {
  const plusAncienne = [...enAttente.value].sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime())[0]
  if (plusAncienne) navigateTo(`/verifications/${plusAncienne.id}`)
}

const exporter = useTableExport({
  title: "Vérifications d'identité",
  table,
  periodName: 'Soumission',
  filters: () => [statusFilter.value !== 'all' && `Statut : ${STATUTS[statusFilter.value]?.label}`],
  totals: (rows) => [`${rows.length} demande${rows.length > 1 ? 's' : ''}`, `${rows.filter((r) => r.status === 'pending').length} à examiner`],
  onBlocked: () => showToast('warning', 'Rapport bloqué', 'Autorisez les fenêtres pop-up pour ce site, puis réessayez.'),
})

function apresRejet({ succeeded, failed }: { succeeded: any[]; failed: any[] }) {
  if (succeeded.length) {
    const n = succeeded.length
    showToast(failed.length ? 'warning' : 'success', `${n} demande${n > 1 ? 's' : ''} rejetée${n > 1 ? 's' : ''}`, failed.length ? `${failed.length} non traitée${failed.length > 1 ? 's' : ''}.` : '')
  }
  table.clearSelection()
  fetchData()
}

async function fetchData(silencieux = false) {
  if (!silencieux) pending.value = true
  try {
    requests.value = await fetchAll('/verifications/')
  } catch {
    if (!silencieux) showToast('error', 'Erreur', 'Impossible de charger les demandes de vérification.')
  } finally {
    pending.value = false
  }
}

onMounted(() => {
  fetchData()
  minuterie = setInterval(() => fetchData(true), 30000)
})
onBeforeUnmount(() => {
  if (minuterie) clearInterval(minuterie)
})
</script>
