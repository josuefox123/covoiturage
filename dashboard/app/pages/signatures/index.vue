<!--
==========================================================
Fichier :
index.vue (signatures des conditions)

Description :
Qui a signé les documents légaux dans l'application : conditions générales
d'utilisation (CGU) et politique de confidentialité. Pour chaque utilisateur :
date et heure de la signature de la version en vigueur, moment (inscription,
connexion, nouvelle version), appareil, adresse IP, et sa date de naissance
(demandée à tous, 18 ans minimum). Ceux qui n'ont pas encore signé le font
obligatoirement à leur prochaine ouverture de l'application.

Données : GET /api/admin/consentements/ (hors administrateurs et comptes archivés).
Recherche, filtres, période de signature, tri, rapport Excel / PDF ; un clic
ouvre la fiche avec la preuve complète et l'historique des signatures.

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
        <h1 class="text-2xl sm:text-3xl text-text">Signatures des conditions</h1>
        <p class="text-sm text-textMuted mt-0.5">{{ sousTitre }}</p>
      </div>
    </div>

    <!-- Avancement : part des utilisateurs qui ont signé la version en vigueur -->
    <section class="bg-card rounded-card shadow-card p-5 mb-5" aria-labelledby="titre-avancement">
      <div class="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="titre-avancement" class="text-sm font-semibold text-text">Version en vigueur signée</h2>
        <p class="text-sm text-textMuted tabular-nums">
          <span class="text-2xl font-display text-text">{{ pourcentage }} %</span>
          · {{ stats.signes.toLocaleString('fr-FR') }} sur {{ stats.total.toLocaleString('fr-FR') }} utilisateurs
        </p>
      </div>
      <div class="mt-3 h-2.5 rounded-full bg-background overflow-hidden" role="progressbar" :aria-valuenow="pourcentage" aria-valuemin="0" aria-valuemax="100" aria-label="Part des utilisateurs qui ont signé">
        <div class="h-full rounded-full bg-success transition-[width] duration-500" :style="{ width: `${pourcentage}%` }"></div>
      </div>
      <div class="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-2">
        <button
          v-for="c in raccourcis"
          :key="c.cle"
          type="button"
          class="text-left rounded-xl border px-4 py-3 transition-colors"
          :class="raccourciActif === c.cle ? 'border-primary bg-primary-light/40' : 'border-border hover:border-primary/50'"
          :aria-pressed="raccourciActif === c.cle"
          @click="appliquerRaccourci(c.cle)"
        >
          <p class="text-xs font-semibold text-textMuted">{{ c.label }}</p>
          <p class="text-xl font-display tabular-nums mt-0.5" :class="c.classe">{{ c.valeur.toLocaleString('fr-FR') }}</p>
          <p class="text-xs text-textMuted mt-0.5">{{ c.detail }}</p>
        </button>
      </div>
    </section>

    <div class="bg-card rounded-card shadow-card overflow-hidden">
      <TableToolbar
        :table="table"
        search-placeholder="Nom, téléphone, e-mail…"
        period-label="Date de signature"
        :loading="pending"
        @export="exporter"
        @refresh="fetchData"
      >
        <template #filters>
          <select v-model="statutFilter" class="filter-select" :class="{ 'is-active': statutFilter !== 'all' }" aria-label="Signature">
            <option value="all">Toutes les signatures</option>
            <option value="signe">Version en vigueur signée</option>
            <option value="a_signer">À signer</option>
          </select>
          <select v-model="naissanceFilter" class="filter-select" :class="{ 'is-active': naissanceFilter !== 'all' }" aria-label="Date de naissance">
            <option value="all">Date de naissance : toutes</option>
            <option value="manquante">Date de naissance manquante</option>
            <option value="renseignee">Date de naissance renseignée</option>
          </select>
        </template>
      </TableToolbar>

      <TableGrid
        :table="table"
        :loading="pending && !lignes.length"
        :row-label="(r) => nom(r)"
        :selectable="false"
        empty-title="Aucun utilisateur"
        empty-text="Les signatures faites dans l'application apparaîtront ici."
        empty-icon="ph:signature"
        @row-click="(r) => (detail = r)"
      >
        <template #cell-user="{ row }">
          <div class="flex items-center gap-3 min-w-0">
            <img v-if="row.avatar" :src="getMediaUrl(row.avatar)" alt="" class="w-9 h-9 rounded-full object-cover border border-border shrink-0">
            <span v-else class="w-9 h-9 rounded-full bg-primary-light text-primary font-bold flex items-center justify-center shrink-0">{{ nom(row).charAt(0).toUpperCase() }}</span>
            <div class="min-w-0">
              <p class="font-medium text-text truncate max-w-[200px]">{{ nom(row) }}</p>
              <p class="text-xs text-textMuted">{{ row.phone }}</p>
            </div>
          </div>
        </template>
        <template #cell-statut="{ row }">
          <TableBadge :tone="statut(row).tone">{{ statut(row).label }}</TableBadge>
        </template>
        <template #cell-cgu="{ row }">
          <CelluleSignature :preuve="row.documents?.cgu" />
        </template>
        <template #cell-confidentialite="{ row }">
          <CelluleSignature :preuve="row.documents?.confidentialite" />
        </template>
        <template #cell-moment="{ row }">
          <p class="text-text whitespace-nowrap">{{ moment(row) || '—' }}</p>
          <p v-if="appareil(row)" class="text-xs text-textMuted">{{ appareil(row) }}</p>
        </template>
        <template #cell-naissance="{ row }">
          <template v-if="row.date_of_birth">
            <p class="text-text whitespace-nowrap">{{ formatDate(row.date_of_birth) }}</p>
            <p class="text-xs text-textMuted">{{ row.age }} ans</p>
          </template>
          <TableBadge v-else tone="warning">Manquante</TableBadge>
        </template>
        <template #actions="{ row }">
          <button type="button" class="row-action" title="Voir la preuve de signature" @click.stop="detail = row">
            <Icon name="ph:eye" class="w-5 h-5" />
          </button>
        </template>
      </TableGrid>

      <TablePagination :table="table" />
    </div>
    <div class="h-20"></div>

    <TableDrawer
      :show="!!detail"
      :title="detail ? nom(detail) : ''"
      :subtitle="detail ? `Inscrit le ${formatDate(detail.created_at)}` : ''"
      icon="ph:signature"
      :badges="detail ? [{ label: statut(detail).label, tone: statut(detail).tone }] : []"
      :sections="detailSections"
      @close="detail = null"
    >
      <div v-if="detail?.historique?.length" class="mt-2">
        <h3 class="text-xs font-semibold text-textMuted mb-2">Historique des signatures</h3>
        <ol class="space-y-2">
          <li v-for="(h, i) in detail.historique" :key="i" class="flex items-start gap-3 text-sm">
            <Icon name="ph:check-circle-fill" class="w-4 h-4 mt-0.5 shrink-0" :class="h.a_jour ? 'text-success' : 'text-textMuted'" />
            <div>
              <p class="text-text">{{ DOCUMENTS[h.document] || h.document }} — version du {{ formatDate(h.version) }}</p>
              <p class="text-xs text-textMuted">{{ formatDate(h.accepted_at, true) }} · {{ h.source_label }}{{ h.platform ? ` · ${h.platform}` : '' }}</p>
            </div>
          </li>
        </ol>
      </div>
      <p v-else-if="detail" class="text-sm text-textMuted mt-2">
        Aucune signature pour l'instant. L'application lui demandera de signer à sa prochaine ouverture.
      </p>
    </TableDrawer>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted, h, type PropType } from 'vue'
import { useDataTable, type Column, type DrawerSection } from '~/composables/useDataTable'
import { useTableExport } from '~/composables/useTableExport'
import { formatDate } from '~/utils/tableExport'

useHead({ title: 'Signatures des conditions' })

const { fetchApi } = useApi()
const { fetchAll } = useFetchAll()

const lignes = ref<any[]>([])
const versions = ref<Record<string, string>>({})
const pending = ref(true)
const statutFilter = ref<'all' | 'signe' | 'a_signer'>('all')
const naissanceFilter = ref<'all' | 'manquante' | 'renseignee'>('all')
const detail = ref<any | null>(null)
const toast = reactive({ show: false, type: 'success' as any, title: '', message: '' })

function showToast(type: string, title: string, msg = '') {
  toast.type = type; toast.title = title; toast.message = msg; toast.show = true
}

const DOCUMENTS: Record<string, string> = {
  cgu: "Conditions générales d'utilisation",
  confidentialite: 'Politique de confidentialité',
}
const STATUTS: Record<string, { label: string; tone: any }> = {
  signe: { label: 'Signé', tone: 'success' },
  ancienne_version: { label: 'Ancienne version', tone: 'warning' },
  non_signe: { label: 'Pas encore signé', tone: 'danger' },
}
const statut = (r: any) => STATUTS[r.statut] || { label: r.statut, tone: 'neutral' }
const nom = (r: any) => r.full_name || r.phone || 'Sans nom'

/** Signature la plus récente parmi les documents (date affichée et filtrée par période). */
function derniere(r: any) {
  const preuves = Object.values(r.documents || {}).filter(Boolean) as any[]
  return preuves.sort((a, b) => new Date(b.accepted_at).getTime() - new Date(a.accepted_at).getTime())[0] || null
}
const moment = (r: any) => derniere(r)?.source_label || ''
const appareil = (r: any) => {
  const p = derniere(r)
  if (!p?.platform) return ''
  const plateforme = ({ android: 'Android', ios: 'iPhone', web: 'Navigateur' } as Record<string, string>)[p.platform] || p.platform
  return p.app_version ? `${plateforme} · app ${p.app_version}` : plateforme
}
const texteSignature = (p: any) => (p ? `${formatDate(p.accepted_at, true)}${p.a_jour ? '' : ` (version du ${formatDate(p.version)})`}` : '')

/** Date et heure de signature d'un document, ou « Pas signé ». */
const CelluleSignature = (props: { preuve: any }) => {
  const p = props.preuve
  if (!p) return h('span', { class: 'text-textMuted' }, 'Pas signé')
  return h('div', [
    h('p', { class: 'text-text whitespace-nowrap tabular-nums' }, formatDate(p.accepted_at, true)),
    p.a_jour
      ? null
      : h('p', { class: 'text-xs text-warning-dark' }, `Version du ${formatDate(p.version)}`),
  ])
}
CelluleSignature.props = { preuve: { type: Object as PropType<any>, default: null } }

const columns: Column[] = [
  { key: 'user', label: 'Utilisateur', sortable: true, value: nom },
  { key: 'phone', label: 'Téléphone', exportOnly: true, value: (r) => r.phone },
  { key: 'email', label: 'E-mail', exportOnly: true, value: (r) => r.email || '' },
  { key: 'statut', label: 'Statut', sortable: true, value: (r) => statut(r).label },
  { key: 'cgu', label: 'CGU signées le', sortable: true, value: (r) => r.documents?.cgu?.accepted_at || '', exportValue: (r) => texteSignature(r.documents?.cgu) },
  { key: 'confidentialite', label: 'Confidentialité signée le', sortable: true, value: (r) => r.documents?.confidentialite?.accepted_at || '', exportValue: (r) => texteSignature(r.documents?.confidentialite) },
  { key: 'moment', label: 'Moment', sortable: true, value: moment },
  { key: 'appareil', label: 'Appareil', exportOnly: true, value: appareil },
  { key: 'ip', label: 'Adresse IP', exportOnly: true, value: (r) => derniere(r)?.ip_address || '' },
  { key: 'naissance', label: 'Date de naissance', sortable: true, value: (r) => r.date_of_birth || '', exportValue: (r) => (r.date_of_birth ? `${formatDate(r.date_of_birth)} (${r.age} ans)` : 'Manquante') },
  { key: 'inscription', label: 'Inscrit le', exportOnly: true, value: (r) => formatDate(r.created_at) },
]

const filtreActif = computed(() => (r: any) => {
  if (statutFilter.value === 'signe' && r.statut !== 'signe') return false
  if (statutFilter.value === 'a_signer' && r.statut === 'signe') return false
  if (naissanceFilter.value === 'manquante' && r.date_of_birth) return false
  if (naissanceFilter.value === 'renseignee' && !r.date_of_birth) return false
  return true
})

const table = useDataTable({
  rows: lignes,
  columns,
  searchText: (r) => [nom(r), r.phone, r.email],
  dateOf: (r) => derniere(r)?.accepted_at || null,
  filter: filtreActif,
  defaultSort: { key: 'cgu', dir: 'desc' },
})

const stats = computed(() => {
  const total = lignes.value.length
  const signes = lignes.value.filter((r) => r.statut === 'signe').length
  return {
    total,
    signes,
    aSigner: total - signes,
    sansNaissance: lignes.value.filter((r) => !r.date_of_birth).length,
  }
})
const pourcentage = computed(() => (stats.value.total ? Math.round((stats.value.signes / stats.value.total) * 100) : 0))

const dateVersion = computed(() => (versions.value.cgu ? formatDate(versions.value.cgu) : ''))
const sousTitre = computed(() =>
  `CGU et politique de confidentialité${dateVersion.value ? ` · version du ${dateVersion.value}` : ''} · signature obligatoire dans l'application`
)

type Raccourci = 'signe' | 'a_signer' | 'naissance'
const raccourcis = computed(() => [
  { cle: 'signe' as Raccourci, label: 'Ont signé', valeur: stats.value.signes, classe: 'text-success', detail: 'Version en vigueur, avec date et heure' },
  { cle: 'a_signer' as Raccourci, label: 'À signer', valeur: stats.value.aSigner, classe: stats.value.aSigner ? 'text-warning-dark' : 'text-text', detail: "Signature demandée à l'ouverture de l'app" },
  { cle: 'naissance' as Raccourci, label: 'Sans date de naissance', valeur: stats.value.sansNaissance, classe: stats.value.sansNaissance ? 'text-warning-dark' : 'text-text', detail: "Demandée avant de continuer dans l'app" },
])
const raccourciActif = computed<Raccourci | null>(() => {
  if (naissanceFilter.value === 'manquante' && statutFilter.value === 'all') return 'naissance'
  if (naissanceFilter.value === 'all' && statutFilter.value !== 'all') return statutFilter.value
  return null
})
function appliquerRaccourci(cle: Raccourci) {
  if (raccourciActif.value === cle) {
    statutFilter.value = 'all'
    naissanceFilter.value = 'all'
    return
  }
  statutFilter.value = cle === 'naissance' ? 'all' : cle
  naissanceFilter.value = cle === 'naissance' ? 'manquante' : 'all'
}

const SOURCES_PLATEFORME: Record<string, string> = { android: 'Android', ios: 'iPhone', web: 'Navigateur' }

function sectionPreuve(cle: string, p: any): DrawerSection {
  if (!p) {
    return { title: DOCUMENTS[cle], items: [{ label: 'Signature', value: 'Pas encore signé', tone: 'danger' }] }
  }
  return {
    title: DOCUMENTS[cle],
    items: [
      { label: 'Signé le', value: formatDate(p.accepted_at, true), strong: true },
      { label: 'Version', value: `${formatDate(p.version)}${p.a_jour ? ' (en vigueur)' : ' (ancienne)'}`, tone: p.a_jour ? 'success' : 'warning' },
      { label: 'Moment', value: p.source_label },
      { label: 'Appareil', value: [SOURCES_PLATEFORME[p.platform] || p.platform, p.app_version && `app ${p.app_version}`].filter(Boolean).join(' · ') || '—' },
      { label: 'Adresse IP', value: p.ip_address || '—', mono: true },
      { label: 'Logiciel', value: p.user_agent || '—', mono: true },
    ],
  }
}

const detailSections = computed<DrawerSection[]>(() => {
  const r = detail.value
  if (!r) return []
  return [
    {
      title: 'Utilisateur',
      items: [
        { label: 'Téléphone', value: r.phone, mono: true },
        { label: 'E-mail', value: r.email || '—' },
        { label: 'Date de naissance', value: r.date_of_birth ? `${formatDate(r.date_of_birth)} (${r.age} ans)` : 'Manquante', tone: r.date_of_birth ? undefined : 'warning' },
      ],
    },
    sectionPreuve('cgu', r.documents?.cgu),
    sectionPreuve('confidentialite', r.documents?.confidentialite),
  ]
})

const exporter = useTableExport({
  title: 'Signatures des conditions',
  table,
  periodName: 'Signature',
  filters: () => [
    statutFilter.value === 'signe' && 'Version en vigueur signée',
    statutFilter.value === 'a_signer' && 'À signer',
    naissanceFilter.value === 'manquante' && 'Date de naissance manquante',
    naissanceFilter.value === 'renseignee' && 'Date de naissance renseignée',
  ],
  totals: (rows) => {
    const signes = rows.filter((r) => r.statut === 'signe').length
    return [`${rows.length} utilisateur${rows.length > 1 ? 's' : ''}`, `${signes} signé${signes > 1 ? 's' : ''}`, `${rows.length - signes} à signer`]
  },
  onBlocked: () => showToast('warning', 'Rapport bloqué', 'Autorisez les fenêtres pop-up pour ce site, puis réessayez.'),
})

async function fetchData() {
  pending.value = true
  try {
    // La première page donne aussi les versions en vigueur
    const premiere: any = await fetchApi('/admin/consentements/?page_size=1')
    versions.value = premiere?.versions_en_vigueur || {}
    lignes.value = await fetchAll('/admin/consentements/')
  } catch {
    showToast('error', 'Erreur', 'Impossible de charger les signatures.')
  } finally {
    pending.value = false
  }
}

onMounted(fetchData)
</script>
