<!--
==========================================================
Fichier :
index.vue (versements conducteurs)

Description :
Demandes de retrait des conducteurs (Mobile Money) : recherche (conducteur,
téléphone, référence), statut, opérateur, mode, période de la demande, tri,
sélection, rapport Excel / PDF et fiche détaillée. Actions selon le statut,
une par une ou en groupe :
- en attente : mettre en traitement, ou rejeter (motif obligatoire) ;
- en traitement : marquer payé (référence du virement), ou rejeter ;
- échoué : relancer ;
- vérifier un virement automatique auprès de FeexPay.
Un rejet recrédite le montant sur le solde du conducteur.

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
        <h1 class="text-2xl sm:text-3xl text-text">Versements aux conducteurs</h1>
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
        search-placeholder="Conducteur, téléphone, référence…"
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
          <select v-model="operatorFilter" class="filter-select" :class="{ 'is-active': operatorFilter !== 'all' }" aria-label="Opérateur">
            <option value="all">Tous les opérateurs</option>
            <option v-for="(libelle, key) in OPERATEURS" :key="key" :value="key">{{ libelle }}</option>
          </select>
          <select v-model="modeFilter" class="filter-select" :class="{ 'is-active': modeFilter !== 'all' }" aria-label="Mode">
            <option value="all">Automatique et manuel</option>
            <option value="automatic">Automatique (FeexPay)</option>
            <option value="manual">Manuel</option>
          </select>
        </template>
      </TableToolbar>

      <TableGrid
        :table="table"
        :loading="pending"
        :row-label="label"
        empty-title="Aucune demande de retrait"
        empty-text="Les demandes des conducteurs apparaîtront ici."
        empty-icon="ph:hand-coins"
        @row-click="(p) => (detail = p)"
      >
        <template #cell-reference="{ row }">
          <span class="font-mono text-xs text-text">{{ row.payout_reference }}</span>
        </template>
        <template #cell-date="{ row }">
          <p class="text-text whitespace-nowrap">{{ formatDate(row.requested_at) }}</p>
          <p class="text-xs text-textMuted">{{ heure(row.requested_at) }}</p>
        </template>
        <template #cell-driver="{ row }">
          <p class="font-medium text-text truncate max-w-[180px]">{{ row.driver_name || 'Sans nom' }}</p>
          <p class="text-xs text-textMuted">{{ row.driver_phone || row.driver_email }}</p>
        </template>
        <template #cell-amount="{ row }">
          <span class="font-bold text-text tabular-nums whitespace-nowrap">{{ formatFcfa(row.amount) }}</span>
        </template>
        <template #cell-momo="{ row }">
          <p class="text-text whitespace-nowrap">{{ OPERATEURS[row.operator] || row.operator }}</p>
          <p class="text-xs text-textMuted font-mono">{{ row.phone_number }}</p>
        </template>
        <template #cell-mode="{ row }">
          <span class="inline-flex items-center gap-1 text-sm" :class="row.payment_mode === 'automatic' ? 'text-primary' : 'text-textLight'">
            <Icon :name="row.payment_mode === 'automatic' ? 'ph:lightning' : 'ph:user'" class="w-4 h-4" />
            {{ row.payment_mode === 'automatic' ? 'Automatique' : 'Manuel' }}
          </span>
        </template>
        <template #cell-status="{ row }">
          <TableBadge :tone="statut(row).tone">{{ statut(row).label }}</TableBadge>
          <p v-if="row.failure_reason" class="text-xs text-error mt-1 max-w-[220px] truncate" :title="row.failure_reason">{{ row.failure_reason }}</p>
        </template>
        <template #actions="{ row }">
          <div class="flex justify-end gap-1">
            <button v-if="row.status === 'pending'" class="row-action row-action-success" title="Mettre en traitement" @click="ouvrir('traiter', [row])">
              <Icon name="ph:play" class="w-5 h-5" />
            </button>
            <button v-if="row.status === 'processing' || row.status === 'failed'" class="row-action row-action-success" :title="row.status === 'failed' ? 'L’argent est arrivé quand même : marquer payé' : 'Marquer comme payé'" @click="ouvrir('payer', [row])">
              <Icon name="ph:check-square" class="w-5 h-5" />
            </button>
            <button v-if="row.status === 'failed' && !row.en_verification" class="row-action" title="Relancer" @click="ouvrir('relancer', [row])">
              <Icon name="ph:arrow-clockwise" class="w-5 h-5" />
            </button>
            <button v-if="aVerifier(row)" class="row-action" title="Vérifier auprès de FeexPay" @click="verifier(row)">
              <Icon name="ph:magnifying-glass" class="w-5 h-5" />
            </button>
            <button v-if="row.status === 'pending' || row.status === 'processing'" class="row-action row-action-danger" title="Rejeter" @click="ouvrir('rejeter', [row])">
              <Icon name="ph:x" class="w-5 h-5" />
            </button>
          </div>
        </template>
      </TableGrid>

      <TablePagination :table="table" />
    </div>
    <div class="h-20"></div>

    <TableBulkBar :table="table" @export="exporter">
      <button class="bulk-btn" @click="ouvrir('traiter', table.selectedRows.value)"><Icon name="ph:play" class="w-4 h-4" /> Traiter</button>
      <button class="bulk-btn" @click="ouvrir('payer', table.selectedRows.value)"><Icon name="ph:check-square" class="w-4 h-4" /> Marquer payés</button>
      <button class="bulk-btn" @click="ouvrir('relancer', table.selectedRows.value)"><Icon name="ph:arrow-clockwise" class="w-4 h-4" /> Relancer</button>
      <button class="bulk-btn bulk-btn-danger" @click="ouvrir('rejeter', table.selectedRows.value)"><Icon name="ph:x-circle" class="w-4 h-4" /> Rejeter</button>
    </TableBulkBar>

    <TableBulkModal
      v-for="a in ACTIONS"
      :key="a.cle"
      :show="action === a.cle"
      :title="lignes.length > 1 ? a.titrePlusieurs : a.titreUn"
      :description="a.description"
      :confirm-label="a.bouton"
      :tone="a.ton"
      :icon="a.icone"
      :reason-label="a.motif || ''"
      :reason-placeholder="a.exemple || ''"
      :reason-required="!!a.motifObligatoire"
      :rows="lignes"
      :item-label="label"
      :skip="(p) => (a.cle === 'relancer' && p.en_verification ? 'Échec à vérifier d’abord auprès de FeexPay.' : a.statuts.includes(p.status) ? null : `Statut « ${statut(p).label} » : action impossible.`)"
      :action="(p, texte) => executer(a.cle, p, texte)"
      @close="action = null"
      @done="(res) => apresAction(res, a.fait, a.faits)"
    />

    <TableDrawer
      :show="!!detail"
      :title="detail ? formatFcfa(detail.amount) : ''"
      :subtitle="detail ? `${detail.driver_name || 'Conducteur'} · ${formatDate(detail.requested_at, true)}` : ''"
      icon="ph:hand-coins-fill"
      :badges="detail ? [{ label: statut(detail).label, tone: statut(detail).tone }] : []"
      :sections="detailSections"
      @close="detail = null"
    >
      <template v-if="detail" #actions>
        <button v-if="aVerifier(detail)" class="btn-secondary" @click="verifier(detail)">
          <Icon name="ph:magnifying-glass" class="w-4 h-4" /> Vérifier
        </button>
        <button v-if="detail.status === 'pending' || detail.status === 'processing'" class="btn-danger" @click="ouvrir('rejeter', [detail]); detail = null">
          <Icon name="ph:x" class="w-4 h-4" /> Rejeter
        </button>
        <button v-if="detail.status === 'failed' && !detail.en_verification" class="btn-primary" @click="ouvrir('relancer', [detail]); detail = null">
          <Icon name="ph:arrow-clockwise" class="w-4 h-4" /> Relancer
        </button>
        <button v-if="detail.status === 'pending'" class="btn-primary" @click="ouvrir('traiter', [detail]); detail = null">
          <Icon name="ph:play" class="w-4 h-4" /> Mettre en traitement
        </button>
        <button v-if="detail.status === 'processing' || detail.status === 'failed'" class="btn-primary" @click="ouvrir('payer', [detail]); detail = null">
          <Icon name="ph:check-square" class="w-4 h-4" /> Marquer payé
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

useHead({ title: 'Versements aux conducteurs' })

const { fetchApi } = useApi()
const { fetchAll } = useFetchAll()

type CleAction = 'traiter' | 'payer' | 'rejeter' | 'relancer'

const payouts = ref<any[]>([])
const pending = ref(true)
const statusFilter = ref('all')
const operatorFilter = ref('all')
const modeFilter = ref('all')
const detail = ref<any | null>(null)
const action = ref<CleAction | null>(null)
const lignes = ref<any[]>([])
const toast = reactive({ show: false, type: 'success' as any, title: '', message: '' })

function showToast(type: string, title: string, msg = '') {
  toast.type = type; toast.title = title; toast.message = msg; toast.show = true
}

const STATUTS: Record<string, { label: string; tone: any }> = {
  pending: { label: 'En attente', tone: 'warning' },
  processing: { label: 'En traitement', tone: 'info' },
  paid: { label: 'Payé', tone: 'success' },
  failed: { label: 'Échoué / rejeté', tone: 'danger' },
  cancelled: { label: 'Annulé', tone: 'neutral' },
}
// Échec non confirmé par FeexPay : l'argent a pu partir (montant bloqué jusqu'à vérification)
const A_VERIFIER = { label: 'Échec à vérifier', tone: 'warning' }
const aVerifier = (p: any) => (p?.status === 'processing' && p?.payment_mode === 'automatic') || !!p?.en_verification
const OPERATEURS: Record<string, string> = { mtn: 'MTN MoMo', moov: 'Moov Money', celtiis: 'Celtiis Cash' }

const ACTIONS = [
  {
    cle: 'traiter' as const, statuts: ['pending'], bouton: 'Mettre en traitement', ton: 'primary' as const, icone: 'ph:play',
    titreUn: 'Mettre ce retrait en traitement ?', titrePlusieurs: 'Mettre les retraits sélectionnés en traitement ?',
    description: "Le conducteur est prévenu que sa demande est en cours. Faites ensuite le virement, puis « Marquer payé ».",
    motif: 'Note (facultatif)', exemple: 'Ex. : virement prévu cet après-midi', fait: 'mis en traitement', faits: 'mis en traitement',
  },
  {
    cle: 'payer' as const, statuts: ['processing', 'failed'], bouton: 'Confirmer le paiement', ton: 'primary' as const, icone: 'ph:check-square',
    titreUn: 'Confirmer que ce virement a été fait ?', titrePlusieurs: 'Confirmer que ces virements ont été faits ?',
    description: "À ne valider qu'une fois l'argent réellement envoyé (vérifiez dans l'espace marchand FeexPay ou auprès du conducteur). Valable aussi pour un retrait « échoué » dont l'argent est arrivé. Le conducteur reçoit une notification.",
    motif: 'Référence du virement (recommandée)', exemple: 'Ex. : MTN 4837583920', fait: 'marqué payé', faits: 'marqués payés',
  },
  {
    cle: 'rejeter' as const, statuts: ['pending', 'processing'], bouton: 'Rejeter', ton: 'danger' as const, icone: 'ph:x-circle',
    titreUn: 'Rejeter ce retrait ?', titrePlusieurs: 'Rejeter les retraits sélectionnés ?',
    description: 'Le montant redevient disponible sur le solde du conducteur, qui reçoit votre motif.',
    motif: 'Motif du rejet (envoyé au conducteur)', exemple: 'Ex. : numéro Mobile Money invalide', motifObligatoire: true, fait: 'rejeté', faits: 'rejetés',
  },
  {
    cle: 'relancer' as const, statuts: ['failed'], bouton: 'Relancer', ton: 'primary' as const, icone: 'ph:arrow-clockwise',
    titreUn: 'Relancer ce retrait ?', titrePlusieurs: 'Relancer les retraits sélectionnés ?',
    description: "Un nouveau virement part. Vérifiez d'abord dans l'espace marchand FeexPay que l'argent du premier essai n'est pas arrivé, sinon le conducteur sera payé deux fois.",
    motif: 'Note (facultatif)', exemple: '', fait: 'relancé', faits: 'relancés',
  },
]

const statut = (p: any) => (p?.en_verification ? A_VERIFIER : STATUTS[p.status] || { label: p.status_display || p.status, tone: 'neutral' })
const heure = (d: string) => (d ? new Date(d).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : '')
const label = (p: any) => `${p.driver_name || p.driver_phone || 'Conducteur'} · ${formatFcfa(p.amount)}`

const columns: Column[] = [
  { key: 'reference', label: 'Référence', sortable: true, value: (p) => p.payout_reference },
  { key: 'date', label: 'Demandé le', sortable: true, value: (p) => p.requested_at, exportValue: (p) => formatDate(p.requested_at, true) },
  { key: 'driver', label: 'Conducteur', sortable: true, value: (p) => p.driver_name || p.driver_phone },
  { key: 'driverPhone', label: 'Téléphone du conducteur', exportOnly: true, value: (p) => p.driver_phone },
  { key: 'amount', label: 'Montant (FCFA)', sortable: true, align: 'right', numeric: true, value: (p) => Number(p.amount) || 0, exportValue: (p) => formatNumber(p.amount) },
  { key: 'momo', label: 'Mobile Money', sortable: true, value: (p) => `${OPERATEURS[p.operator] || p.operator} ${p.phone_number || ''}`.trim() },
  { key: 'mode', label: 'Mode', sortable: true, value: (p) => (p.payment_mode === 'automatic' ? 'Automatique' : 'Manuel') },
  { key: 'status', label: 'Statut', sortable: true, value: (p) => statut(p).label },
  { key: 'feexpay', label: 'Référence FeexPay', exportOnly: true, value: (p) => p.feexpay_reference || '' },
  { key: 'failure', label: 'Motif / erreur', exportOnly: true, value: (p) => p.failure_reason || p.admin_note || '' },
  { key: 'paidAt', label: 'Payé le', exportOnly: true, value: (p) => (p.paid_at ? formatDate(p.paid_at, true) : '') },
]

const table = useDataTable({
  rows: payouts,
  columns,
  searchText: (p) => [p.payout_reference, p.feexpay_reference, p.driver_name, p.driver_phone, p.driver_email, p.phone_number, p.ride_route],
  dateOf: (p) => p.requested_at,
  filter: computed(() => (p: any) =>
    (statusFilter.value === 'all' || p.status === statusFilter.value)
    && (operatorFilter.value === 'all' || p.operator === operatorFilter.value)
    && (modeFilter.value === 'all' || p.payment_mode === modeFilter.value)),
  defaultSort: { key: 'date', dir: 'desc' },
})

const somme = (rows: any[]) => rows.reduce((n, p) => n + (Number(p.amount) || 0), 0)
const parStatut = (rows: any[], s: string) => rows.filter((p) => p.status === s)

const sousTitre = computed(() => {
  const n = payouts.value.length
  const attente = parStatut(payouts.value, 'pending').length
  return `${n.toLocaleString('fr-FR')} demande${n > 1 ? 's' : ''} de retrait${attente ? ` · ${attente} en attente` : ''}`
})

const statCards = computed(() => {
  const rows = table.filtered.value
  const carte = (labelCarte: string, liste: any[], classe: string) => ({
    label: labelCarte, value: formatFcfa(somme(liste)), detail: `${liste.length} demande${liste.length > 1 ? 's' : ''}`, class: classe,
  })
  return [
    carte('En attente', parStatut(rows, 'pending'), 'text-warning-dark'),
    carte('En traitement', parStatut(rows, 'processing'), 'text-primary'),
    carte('Versé', parStatut(rows, 'paid'), 'text-success'),
    carte('Échoués ou rejetés', parStatut(rows, 'failed'), 'text-error'),
  ]
})

const exporter = useTableExport({
  title: 'Versements aux conducteurs',
  table,
  periodName: 'Demande',
  filters: () => [
    statusFilter.value !== 'all' && `Statut : ${STATUTS[statusFilter.value]?.label}`,
    operatorFilter.value !== 'all' && `Opérateur : ${OPERATEURS[operatorFilter.value]}`,
    modeFilter.value !== 'all' && `Mode : ${modeFilter.value === 'automatic' ? 'automatique' : 'manuel'}`,
  ],
  totals: (rows) => [`${rows.length} demande${rows.length > 1 ? 's' : ''}`, `Montant total : ${formatFcfa(somme(rows))}`, `Versé : ${formatFcfa(somme(parStatut(rows, 'paid')))}`],
  onBlocked: () => showToast('warning', 'Rapport bloqué', 'Autorisez les fenêtres pop-up pour ce site, puis réessayez.'),
})

const detailSections = computed<DrawerSection[]>(() => {
  const p = detail.value
  if (!p) return []
  return [
    { title: 'Retrait', items: [
      { label: 'Montant', value: formatFcfa(p.amount), strong: true },
      { label: 'Statut', value: statut(p).label, tone: statut(p).tone },
      { label: 'Mobile Money', value: `${OPERATEURS[p.operator] || p.operator} ${p.phone_number || ''}`.trim() },
      { label: 'Mode', value: p.payment_mode === 'automatic' ? 'Automatique (FeexPay)' : 'Manuel' },
      { label: 'Référence Zemy', value: p.payout_reference, mono: true },
      { label: 'Référence FeexPay', value: p.feexpay_reference, mono: true },
    ] },
    { title: 'Suivi', items: [
      { label: 'Demandé le', value: formatDate(p.requested_at, true) },
      { label: 'Traité le', value: p.processed_at ? formatDate(p.processed_at, true) : null },
      { label: 'Payé le', value: p.paid_at ? formatDate(p.paid_at, true) : null },
      { label: 'Échec le', value: p.failed_at ? formatDate(p.failed_at, true) : null },
      { label: 'Motif / erreur', value: p.failure_reason, tone: p.failure_reason ? 'danger' : undefined },
      { label: 'Code d\'erreur', value: p.failure_code, mono: true },
      { label: 'Note de l\'équipe', value: p.admin_note },
    ] },
    { title: 'Conducteur', items: [
      { label: 'Nom', value: p.driver_name || '' },
      { label: 'Téléphone', value: p.driver_phone },
      { label: 'E-mail', value: p.driver_email || '' },
      { label: 'Trajet lié', value: p.ride_route || null },
    ] },
  ]
})

function ouvrir(cle: CleAction, rows: any[]) {
  lignes.value = [...rows]
  action.value = cle
}

/** Appel au serveur pour une ligne (le texte saisi sert de note, de référence ou de motif). */
function executer(cle: CleAction, p: any, texte: string) {
  const chemin = { traiter: 'approve', payer: 'mark-paid', rejeter: 'reject', relancer: 'retry' }[cle]
  const body: Record<string, string> = { admin_note: texte || '' }
  if (cle === 'payer' && texte && lignes.value.length === 1) body.feexpay_reference = texte
  return fetchApi(`/driver-payouts/${p.id}/${chemin}/`, { method: 'POST', body })
}

function apresAction({ succeeded, failed }: { succeeded: any[]; failed: any[] }, fait: string, faits: string) {
  if (succeeded.length) {
    const n = succeeded.length
    showToast(
      failed.length ? 'warning' : 'success',
      `${n} retrait${n > 1 ? 's' : ''} ${n > 1 ? faits : fait}`,
      failed.length ? `${failed.length} non traité${failed.length > 1 ? 's' : ''} : voir le détail.` : '',
    )
  }
  table.clearSelection()
  fetchData()
}

async function verifier(p: any) {
  try {
    const res: any = await fetchApi(`/driver-payouts/${p.id}/check-status/`)
    showToast('info', 'Statut du virement', `FeexPay : ${res?.feexpay_status || res?.status || 'inconnu'}`)
    await fetchData()
    if (detail.value?.id === p.id) detail.value = payouts.value.find((x) => x.id === p.id) || null
  } catch (e: any) {
    showToast('error', 'Vérification impossible', e?.data?.error || 'FeexPay ne répond pas pour le moment.')
  }
}

async function fetchData() {
  pending.value = true
  try {
    payouts.value = await fetchAll('/driver-payouts/')
  } catch {
    showToast('error', 'Erreur', 'Impossible de charger les demandes de retrait.')
  } finally {
    pending.value = false
  }
}

onMounted(fetchData)
</script>
