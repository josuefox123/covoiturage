<!--
==========================================================
Fichier :
index.vue

Description :
Commissions et prix conseillé : les réglages qui pilotent l'application mobile.
- Trajets : commission ajoutée au prix fixé par le conducteur (le passager paie
  la somme ; le conducteur ne voit jamais la commission dans l'app).
- Colis : même principe sur le prix du transport d'un colis.
- Prix conseillé : prix par km et marge ; l'aperçu est calculé par le serveur,
  exactement comme l'app le propose au conducteur à la publication.
Modifications visibles avant enregistrement, erreurs affichées sous chaque champ.

Projet :
Zemy
==========================================================
-->
<template>
  <div class="max-w-5xl mx-auto space-y-6">
    <ToastNotification :show="toast.show" :type="toast.type" :title="toast.title" :message="toast.message" @close="toast.show = false" />

    <!-- En-tête -->
    <div class="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
      <div class="min-w-0">
        <h1 class="text-2xl font-bold text-text">Commissions et prix</h1>
        <p class="text-textMuted mt-1 max-w-2xl">
          Ces réglages s'appliquent tout de suite à l'application mobile : commission sur chaque place et chaque colis, prix conseillé aux conducteurs.
        </p>
      </div>
      <div v-if="brouillon" class="flex flex-wrap items-center gap-2">
        <span v-if="modifie" class="inline-flex items-center gap-1.5 text-sm font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
          <Icon name="ph:pencil-simple-line" class="w-4 h-4" /> Modifications non enregistrées
        </span>
        <span v-else-if="enregistreLe" class="inline-flex items-center gap-1.5 text-sm text-textMuted px-1">
          <Icon name="ph:check-circle" class="w-4 h-4 text-green-600" /> Enregistré {{ enregistreLe }}
        </span>
        <button v-if="modifie" type="button" class="btn-secondary" :disabled="enregistrement" @click="annuler">Annuler</button>
        <button type="button" class="btn-primary" :disabled="!modifie || enregistrement" @click="enregistrer">
          <Icon :name="enregistrement ? 'ph:spinner' : 'ph:floppy-disk'" class="w-4 h-4" :class="{ 'animate-spin': enregistrement }" />
          {{ enregistrement ? 'Enregistrement…' : 'Enregistrer' }}
        </button>
      </div>
    </div>

    <!-- Chargement / erreur -->
    <div v-if="erreurChargement" class="bg-red-50 border border-red-200 text-red-700 p-4 rounded-xl flex items-start gap-3">
      <Icon name="ph:warning-circle" class="w-5 h-5 shrink-0 mt-0.5" />
      <div class="flex-1">
        <p class="font-semibold">{{ erreurChargement }}</p>
        <button type="button" class="text-sm font-semibold underline mt-1" @click="charger">Réessayer</button>
      </div>
    </div>
    <div v-else-if="!brouillon" class="bg-card rounded-2xl border border-border p-10 flex items-center justify-center text-textMuted gap-3">
      <Icon name="ph:spinner" class="w-6 h-6 animate-spin text-primary" /> Chargement des réglages…
    </div>

    <template v-else>
      <div v-if="erreurGenerale" class="bg-red-50 border border-red-200 text-red-700 p-4 rounded-xl flex items-start gap-3">
        <Icon name="ph:warning-circle" class="w-5 h-5 shrink-0 mt-0.5" />
        <p>{{ erreurGenerale }}</p>
      </div>

      <!-- Onglets -->
      <div class="flex gap-1 p-1 bg-background border border-border rounded-xl w-full sm:w-fit overflow-x-auto" role="tablist">
        <button
          v-for="o in onglets" :key="o.cle" type="button" role="tab" :aria-selected="onglet === o.cle"
          class="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold whitespace-nowrap transition-colors"
          :class="onglet === o.cle ? 'bg-card text-primary shadow-sm' : 'text-textMuted hover:text-text'"
          @click="onglet = o.cle"
        >
          <Icon :name="o.icone" class="w-4 h-4" />
          {{ o.libelle }}
          <span v-if="o.actif !== undefined" class="w-2 h-2 rounded-full" :class="o.actif ? 'bg-green-500' : 'bg-gray-300'" :title="o.actif ? 'Activée' : 'Désactivée'" />
          <span v-if="erreursOnglet(o.cle)" class="w-2 h-2 rounded-full bg-red-500" title="Champ à corriger" />
        </button>
      </div>

      <!-- ===================== TRAJETS / COLIS ===================== -->
      <template v-for="c in commissions" :key="c.cle">
      <section v-if="onglet === c.cle" class="space-y-6">
        <div class="bg-card rounded-2xl border border-border p-5 sm:p-6 space-y-6">
          <div class="flex items-start justify-between gap-4">
            <div class="min-w-0">
              <h2 class="text-lg font-bold text-text">{{ c.titre }}</h2>
              <p class="text-sm text-textMuted mt-1 max-w-2xl">{{ c.explication }}</p>
            </div>
            <label class="relative inline-flex items-center cursor-pointer shrink-0 mt-1" :title="brouillon[c.actif] ? 'Désactiver' : 'Activer'">
              <input v-model="brouillon[c.actif]" type="checkbox" class="sr-only peer" :aria-label="`Activer la ${c.titre.toLowerCase()}`">
              <span class="w-11 h-6 bg-gray-300 rounded-full peer-checked:bg-primary transition-colors after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-transform peer-checked:after:translate-x-5" />
            </label>
          </div>

          <div v-if="!brouillon[c.actif]" class="flex items-center gap-2 text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3">
            <Icon name="ph:info" class="w-4 h-4 shrink-0" />
            Commission désactivée : Zemy ne prend rien, {{ c.payeur }} paie seulement le prix du conducteur.
          </div>

          <div class="grid grid-cols-1 md:grid-cols-3 gap-4" :class="{ 'opacity-50': !brouillon[c.actif] }">
            <ChampReglage
              v-model="brouillon[c.pourcentage]" libelle="Pourcentage" unite="%" :pas="0.5" :raccourcis="[5, 8, 10, 12, 15]"
              aide="Part du prix du conducteur ajoutée pour Zemy." :erreur="erreurs[c.pourcentage]" :desactive="!brouillon[c.actif]"
            />
            <ChampReglage
              v-model="brouillon[c.minimum]" libelle="Minimum" unite="FCFA" :raccourcis="[50, 100, 200, 500]"
              aide="Commission prise même sur un petit prix." :erreur="erreurs[c.minimum]" :desactive="!brouillon[c.actif]"
            />
            <ChampReglage
              v-model="brouillon[c.maximum]" libelle="Maximum" unite="FCFA" :raccourcis="[1000, 2000, 5000]" vide-possible
              aide="Laisser vide pour aucune limite." :erreur="erreurs[c.maximum]" :desactive="!brouillon[c.actif]"
            />
          </div>
        </div>

        <!-- Simulateur -->
        <div class="bg-card rounded-2xl border border-border p-5 sm:p-6 space-y-5">
          <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <h3 class="font-bold text-text">Simuler</h3>
              <p class="text-sm text-textMuted mt-0.5">Avec les réglages ci-dessus, même non enregistrés.</p>
            </div>
            <label class="block">
              <span class="text-xs font-semibold text-textMuted">{{ c.libellePrix }}</span>
              <div class="relative mt-1">
                <input v-model.number="simulation[c.cle]" type="number" min="0" step="50" inputmode="numeric"
                  class="w-full sm:w-48 bg-white border border-border rounded-lg px-3 py-2 pr-14 font-bold text-text focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary">
                <span class="absolute right-3 top-2.5 text-xs text-textMuted">FCFA</span>
              </div>
            </label>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div class="rounded-xl border border-border p-4">
              <p class="text-xs font-semibold text-textMuted">{{ c.recoit }}</p>
              <p class="text-xl font-black text-text mt-1 tabular-nums">{{ fcfa(simule(c).prix) }}</p>
            </div>
            <div class="rounded-xl border border-primary/30 bg-primary/5 p-4">
              <p class="text-xs font-semibold text-primary">Commission Zemy</p>
              <p class="text-xl font-black text-primary mt-1 tabular-nums">+ {{ fcfa(simule(c).commission) }}</p>
              <p class="text-xs text-textMuted mt-0.5">{{ simule(c).taux }} du prix</p>
            </div>
            <div class="rounded-xl border border-green-200 bg-green-50 p-4">
              <p class="text-xs font-semibold text-green-800">{{ c.paie }}</p>
              <p class="text-xl font-black text-green-700 mt-1 tabular-nums">{{ fcfa(simule(c).total) }}</p>
            </div>
          </div>

          <div class="overflow-x-auto -mx-1">
            <table class="w-full text-sm">
              <thead>
                <tr class="text-left text-xs text-textMuted border-b border-border">
                  <th class="py-2 px-1 font-semibold">{{ c.libellePrix }}</th>
                  <th class="py-2 px-1 font-semibold text-right">Commission</th>
                  <th class="py-2 px-1 font-semibold text-right">{{ c.paie }}</th>
                  <th class="py-2 px-1 font-semibold text-right">Taux réel</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="prix in EXEMPLES" :key="prix" class="border-b border-border/60 last:border-0">
                  <td class="py-2 px-1 tabular-nums">{{ fcfa(prix) }}</td>
                  <td class="py-2 px-1 text-right tabular-nums font-semibold text-primary">{{ fcfa(commissionDe(c, prix)) }}</td>
                  <td class="py-2 px-1 text-right tabular-nums">{{ fcfa(prix + commissionDe(c, prix)) }}</td>
                  <td class="py-2 px-1 text-right tabular-nums text-textMuted">{{ taux(commissionDe(c, prix), prix) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>
      </template>

      <!-- ===================== PRIX CONSEILLÉ ===================== -->
      <section v-if="onglet === 'prix'" class="space-y-6">
        <div class="bg-card rounded-2xl border border-border p-5 sm:p-6 space-y-6">
          <div>
            <h2 class="text-lg font-bold text-text">Prix conseillé aux conducteurs</h2>
            <p class="text-sm text-textMuted mt-1 max-w-2xl">
              À la publication d'un trajet, l'app propose un prix par place : distance × prix par km, avec un minimum et un maximum autour.
              Le conducteur reste libre de son prix.
            </p>
          </div>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <ChampReglage
              v-model="brouillon.price_per_km" libelle="Prix par kilomètre" unite="FCFA / km" :raccourcis="[10, 15, 20, 25, 30, 40, 50]"
              aide="Prix conseillé = distance × ce montant, arrondi à 25, 50 ou 100 F selon le montant." :erreur="erreurs.price_per_km"
            />
            <ChampReglage
              v-model="brouillon.price_margin_percent" libelle="Marge autour du prix conseillé" unite="%" :raccourcis="[10, 15, 20, 25, 30]"
              aide="Écart du minimum et du maximum proposés au conducteur." :erreur="erreurs.price_margin_percent"
            />
          </div>
        </div>

        <div class="bg-card rounded-2xl border border-border p-5 sm:p-6 space-y-4">
          <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <h3 class="font-bold text-text">Ce que verra le conducteur</h3>
              <p class="text-sm text-textMuted mt-0.5">
                <template v-if="apercuServeur">Calculé par le serveur avec les réglages ci-dessus, comme dans l'app.</template>
                <template v-else>Aperçu calculé ici (le serveur ne propose pas encore l'aperçu).</template>
              </p>
            </div>
            <label class="block">
              <span class="text-xs font-semibold text-textMuted">Autre distance</span>
              <div class="relative mt-1">
                <input v-model.number="distanceLibre" type="number" min="1" max="2000" inputmode="numeric" placeholder="Ex. 35"
                  class="w-full sm:w-40 bg-white border border-border rounded-lg px-3 py-2 pr-10 font-semibold focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary">
                <span class="absolute right-3 top-2.5 text-xs text-textMuted">km</span>
              </div>
            </label>
          </div>

          <div class="overflow-x-auto -mx-1">
            <table class="w-full text-sm">
              <thead>
                <tr class="text-left text-xs text-textMuted border-b border-border">
                  <th class="py-2 px-1 font-semibold">Distance</th>
                  <th class="py-2 px-1 font-semibold text-right">Minimum</th>
                  <th class="py-2 px-1 font-semibold text-right">Conseillé</th>
                  <th class="py-2 px-1 font-semibold text-right">Maximum</th>
                  <th class="py-2 px-1 font-semibold text-right hidden sm:table-cell">Exemple</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="ligne in apercu" :key="ligne.km" class="border-b border-border/60 last:border-0" :class="{ 'bg-primary/5': ligne.libre }">
                  <td class="py-2.5 px-1 font-semibold text-text tabular-nums">{{ ligne.km }} km</td>
                  <td class="py-2.5 px-1 text-right tabular-nums text-textMuted">{{ ligne.chargement ? '…' : fcfa(ligne.min) }}</td>
                  <td class="py-2.5 px-1 text-right tabular-nums font-bold text-primary">{{ ligne.chargement ? '…' : fcfa(ligne.conseille) }}</td>
                  <td class="py-2.5 px-1 text-right tabular-nums text-textMuted">{{ ligne.chargement ? '…' : fcfa(ligne.max) }}</td>
                  <td class="py-2.5 px-1 text-right text-xs text-textMuted hidden sm:table-cell">{{ ligne.exemple }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import ChampReglage from '~/components/reglages/ChampReglage.vue'

interface Reglages {
  is_commission_active: boolean
  commission_percentage: number | null
  min_commission: number | null
  max_commission: number | null
  is_parcel_commission_active: boolean
  parcel_commission_percentage: number | null
  min_parcel_commission: number | null
  max_parcel_commission: number | null
  price_per_km: number | null
  price_margin_percent: number | null
  updated_at?: string
}

const CHAMPS: (keyof Reglages)[] = [
  'is_commission_active', 'commission_percentage', 'min_commission', 'max_commission',
  'is_parcel_commission_active', 'parcel_commission_percentage', 'min_parcel_commission', 'max_parcel_commission',
  'price_per_km', 'price_margin_percent',
]
const EXEMPLES = [500, 1000, 2500, 5000, 10000, 20000]
const DISTANCES = [
  { km: 5, exemple: 'Dans Cotonou' },
  { km: 15, exemple: 'Cotonou → Calavi' },
  { km: 40, exemple: 'Cotonou → Porto-Novo' },
  { km: 130, exemple: 'Cotonou → Bohicon' },
  { km: 230, exemple: 'Cotonou → Dassa' },
  { km: 420, exemple: 'Cotonou → Parakou' },
]

const { fetchApi } = useApi()

const toast = reactive({ show: false, type: 'success' as 'success' | 'error' | 'warning' | 'info', title: '', message: '' })
const afficherToast = (type: typeof toast.type, title: string, message = '') => Object.assign(toast, { type, title, message, show: true })

const onglet = ref<'trajets' | 'colis' | 'prix'>('trajets')
const original = ref<Reglages | null>(null)
const brouillon = ref<Reglages | null>(null)
const erreurs = ref<Record<string, string>>({})
const erreurGenerale = ref('')
const erreurChargement = ref('')
const enregistrement = ref(false)
const simulation = reactive<Record<string, number>>({ trajets: 2000, colis: 1500 })
const distanceLibre = ref<number | null>(null)

const commissions = [
  {
    cle: 'trajets', titre: 'Commission sur les trajets',
    explication: "Ajoutée au prix fixé par le conducteur : le passager paie les deux. Le conducteur ne voit que son propre prix dans l'app.",
    actif: 'is_commission_active', pourcentage: 'commission_percentage', minimum: 'min_commission', maximum: 'max_commission',
    libellePrix: 'Prix fixé par le conducteur', recoit: 'Le conducteur reçoit', paie: 'Le passager paie', payeur: 'le passager',
  },
  {
    cle: 'colis', titre: 'Commission sur les colis',
    explication: "Ajoutée au prix du transport d'un colis fixé par le conducteur : l'expéditeur paie les deux.",
    actif: 'is_parcel_commission_active', pourcentage: 'parcel_commission_percentage', minimum: 'min_parcel_commission', maximum: 'max_parcel_commission',
    libellePrix: 'Prix du transport', recoit: 'Le conducteur reçoit', paie: "L'expéditeur paie", payeur: "l'expéditeur",
  },
] as const

const onglets = computed(() => [
  { cle: 'trajets' as const, libelle: 'Trajets', icone: 'ph:car', actif: brouillon.value?.is_commission_active },
  { cle: 'colis' as const, libelle: 'Colis', icone: 'ph:package', actif: brouillon.value?.is_parcel_commission_active },
  { cle: 'prix' as const, libelle: 'Prix conseillé', icone: 'ph:lightbulb', actif: undefined },
])

const CHAMPS_ONGLET: Record<string, string[]> = {
  trajets: ['commission_percentage', 'min_commission', 'max_commission'],
  colis: ['parcel_commission_percentage', 'min_parcel_commission', 'max_parcel_commission'],
  prix: ['price_per_km', 'price_margin_percent'],
}
const erreursOnglet = (cle: string) => CHAMPS_ONGLET[cle]?.some((c) => erreurs.value[c])

// ---------------------------------------------------------------- chargement
const normaliser = (d: any): Reglages => {
  const r: any = {}
  for (const c of CHAMPS) {
    const v = d?.[c]
    r[c] = typeof v === 'boolean' ? v : v === null || v === undefined || v === '' ? null : Number(v)
  }
  // Maximum à 0 = aucune limite : affiché vide
  if (!r.max_commission) r.max_commission = null
  if (!r.max_parcel_commission) r.max_parcel_commission = null
  r.updated_at = d?.updated_at
  return r
}

async function charger() {
  erreurChargement.value = ''
  try {
    const d = await fetchApi('/financial-settings/1/')
    original.value = normaliser(d)
    brouillon.value = normaliser(d)
  } catch (e: any) {
    erreurChargement.value = 'Impossible de charger les réglages. Vérifiez votre connexion puis réessayez.'
  }
}
onMounted(charger)

const modifie = computed(() => !!brouillon.value && !!original.value && CHAMPS.some((c) => brouillon.value![c] !== original.value![c]))
const enregistreLe = computed(() => {
  const d = original.value?.updated_at ? new Date(original.value.updated_at) : null
  if (!d || Number.isNaN(d.getTime())) return ''
  return `le ${d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} à ${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`
})

function annuler() {
  if (original.value) brouillon.value = { ...original.value }
  erreurs.value = {}
  erreurGenerale.value = ''
}

// ---------------------------------------------------------------- validation
function verifier(r: Reglages): Record<string, string> {
  const e: Record<string, string> = {}
  const requis = (c: keyof Reglages, msg: string) => { if (r[c] === null || Number.isNaN(r[c] as number)) e[c] = msg }
  requis('commission_percentage', 'Indiquez un pourcentage.')
  requis('min_commission', 'Indiquez un minimum (0 si aucun).')
  requis('parcel_commission_percentage', 'Indiquez un pourcentage.')
  requis('min_parcel_commission', 'Indiquez un minimum (0 si aucun).')
  requis('price_per_km', 'Indiquez un prix par kilomètre.')
  requis('price_margin_percent', 'Indiquez une marge (0 si aucune).')
  for (const c of ['commission_percentage', 'parcel_commission_percentage'] as const) {
    const v = r[c] as number
    if (!e[c] && (v < 0 || v > 100)) e[c] = 'Entre 0 et 100 %.'
  }
  for (const [mini, maxi] of [['min_commission', 'max_commission'], ['min_parcel_commission', 'max_parcel_commission']] as const) {
    if (!e[mini] && (r[mini] as number) < 0) e[mini] = 'Le minimum ne peut pas être négatif.'
    const vmax = r[maxi]
    if (vmax !== null && vmax < 0) e[maxi] = 'Le maximum ne peut pas être négatif.'
    else if (vmax && r[mini] !== null && vmax < (r[mini] as number)) e[maxi] = 'Le maximum doit être au moins égal au minimum.'
  }
  if (!e.price_per_km && ((r.price_per_km as number) < 1 || (r.price_per_km as number) > 10000)) e.price_per_km = 'Entre 1 et 10 000 FCFA.'
  if (!e.price_margin_percent && ((r.price_margin_percent as number) < 0 || (r.price_margin_percent as number) > 90)) e.price_margin_percent = 'Entre 0 et 90 %.'
  return e
}

watch(brouillon, (r) => {
  // On efface l'erreur d'un champ dès qu'il redevient correct
  if (!r || !Object.keys(erreurs.value).length) return
  const e = verifier(r)
  erreurs.value = Object.fromEntries(Object.entries(erreurs.value).filter(([c]) => e[c]))
}, { deep: true })

async function enregistrer() {
  if (!brouillon.value) return
  erreurGenerale.value = ''
  const e = verifier(brouillon.value)
  erreurs.value = e
  if (Object.keys(e).length) {
    const premier = Object.keys(CHAMPS_ONGLET).find((o) => CHAMPS_ONGLET[o]!.some((c) => e[c]))
    if (premier) onglet.value = premier as any
    afficherToast('warning', 'Réglages à corriger', 'Un ou plusieurs champs sont incorrects.')
    return
  }
  enregistrement.value = true
  try {
    const corps: Record<string, any> = {}
    for (const c of CHAMPS) corps[c] = brouillon.value[c]
    const d = await fetchApi('/financial-settings/1/', { method: 'PUT', body: corps })
    original.value = normaliser(d)
    brouillon.value = normaliser(d)
    afficherToast('success', 'Réglages enregistrés', "L'application mobile les utilise dès maintenant.")
  } catch (err: any) {
    const data = err?.data
    if (data && typeof data === 'object' && !Array.isArray(data)) {
      const champs: Record<string, string> = {}
      for (const [c, v] of Object.entries(data)) champs[c] = Array.isArray(v) ? String(v[0]) : String(v)
      erreurs.value = champs
      erreurGenerale.value = champs.detail || champs.error || champs.non_field_errors || ''
    }
    if (!Object.keys(erreurs.value).length || erreurGenerale.value) {
      erreurGenerale.value = erreurGenerale.value || "L'enregistrement a échoué. Vérifiez votre connexion puis réessayez."
    }
    afficherToast('error', 'Réglages non enregistrés', erreurGenerale.value || 'Corrigez les champs indiqués.')
  } finally {
    enregistrement.value = false
  }
}

// ---------------------------------------------------------------- simulateurs
const fr = new Intl.NumberFormat('fr-FR')
const fcfa = (v: number | null | undefined) => (v === null || v === undefined || Number.isNaN(v) ? '—' : `${fr.format(Math.round(v))} F`)
const taux = (commission: number, prix: number) => (prix > 0 ? `${(Math.round((commission / prix) * 1000) / 10).toLocaleString('fr-FR')} %` : '—')

/** Même calcul que le serveur (calculer_commission_zemy). */
function commissionDe(c: (typeof commissions)[number], prix: number): number {
  const r = brouillon.value
  if (!r || !r[c.actif] || !(prix > 0)) return 0
  let commission = Math.floor(prix * ((Number(r[c.pourcentage]) || 0) / 100))
  const mini = Number(r[c.minimum]) || 0
  const maxi = Number(r[c.maximum]) || 0
  if (commission < mini) commission = mini
  if (maxi && commission > maxi) commission = maxi
  return commission
}
function simule(c: (typeof commissions)[number]) {
  const prix = Math.max(0, Number(simulation[c.cle]) || 0)
  const commission = commissionDe(c, prix)
  return { prix, commission, total: prix + commission, taux: taux(commission, prix) }
}

// ---------------------------------------------------------------- aperçu du prix conseillé
interface LigneApercu { km: number; exemple: string; libre?: boolean; min?: number; conseille?: number; max?: number; chargement?: boolean }
const resultats = ref<Record<number, { min: number; conseille: number; max: number }>>({})
const apercuServeur = ref(true)
const chargementApercu = ref(false)

/** Même formule que le serveur (calculer_prix_suggeres), pour un aperçu sans réseau. */
function calculLocal(km: number, prixKm: number, margePct: number) {
  const brut = km * prixKm
  const pas = brut < 1000 ? 25 : brut < 5000 ? 50 : 100
  const arrondi = (v: number) => Math.max(pas, Math.round(v / pas) * pas)
  const conseille = arrondi(brut)
  const marge = Math.min(Math.max(margePct, 0), 90)
  if (!marge) return { min: conseille, conseille, max: conseille }
  let min = arrondi(conseille * (1 - marge / 100))
  let max = arrondi(conseille * (1 + marge / 100))
  if (min >= conseille) min = conseille > pas ? Math.max(pas, conseille - pas) : conseille
  if (max <= conseille) max = conseille + pas
  return { min, conseille, max }
}

const distances = computed(() => {
  const liste: LigneApercu[] = DISTANCES.map((d) => ({ ...d }))
  const libre = Number(distanceLibre.value)
  if (libre > 0 && !liste.some((d) => d.km === libre)) liste.push({ km: Math.round(libre * 10) / 10, exemple: 'Votre distance', libre: true })
  return liste.sort((a, b) => a.km - b.km)
})

const apercu = computed<LigneApercu[]>(() => distances.value.map((d) => {
  const r = resultats.value[d.km]
  return r ? { ...d, ...r } : { ...d, chargement: true }
}))

let minuterieApercu: ReturnType<typeof setTimeout> | null = null
async function calculerApercu() {
  const r = brouillon.value
  if (!r || !(Number(r.price_per_km) > 0)) return
  const prixKm = Number(r.price_per_km)
  const marge = Number(r.price_margin_percent) || 0
  chargementApercu.value = true
  const suivants: Record<number, { min: number; conseille: number; max: number }> = {}
  try {
    await Promise.all(distances.value.map(async (d) => {
      const res: any = await fetchApi(`/rides/suggest-price/?distance_km=${d.km}&price_per_km=${prixKm}&margin_percent=${marge}`)
      // Un serveur pas encore mis à jour ignore l'aperçu (pas de champ « pas ») : calcul local
      if (res?.pas === undefined) throw new Error('apercu-indisponible')
      suivants[d.km] = { min: Number(res.min_price), conseille: Number(res.suggested_price), max: Number(res.max_price) }
    }))
    apercuServeur.value = true
  } catch {
    apercuServeur.value = false
    for (const d of distances.value) suivants[d.km] = calculLocal(d.km, prixKm, marge)
  } finally {
    resultats.value = suivants
    chargementApercu.value = false
  }
}

watch(
  () => [brouillon.value?.price_per_km, brouillon.value?.price_margin_percent, distances.value.map((d) => d.km).join(',')],
  () => {
    if (minuterieApercu) clearTimeout(minuterieApercu)
    minuterieApercu = setTimeout(calculerApercu, 350)
  },
  { immediate: true },
)
</script>
