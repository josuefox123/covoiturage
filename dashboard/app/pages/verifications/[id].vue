<!--
==========================================================
Fichier :
[id].vue (vérification d'identité)

Description :
Examen d'une demande de vérification d'identité, en 3 temps :
1. regarder les documents (selfie, selfie avec la pièce, recto, verso) :
   agrandissement, zoom, rotation, comparaison côte à côte ;
2. s'aider de l'analyse automatique (qualité des photos, comparaison des
   visages, lecture du nom et des dates) — faite dans le navigateur ;
3. cocher les contrôles, puis approuver, ou rejeter avec un motif clair
   (motifs tout prêts) ; on passe ensuite à la demande suivante.

Projet :
Zemy
==========================================================
-->
<template>
  <div class="pb-10">
    <ToastNotification
      :show="toast.show"
      :type="toast.type"
      :title="toast.title"
      :message="toast.message"
      @close="toast.show = false"
    />

    <div v-if="pending" class="flex flex-col items-center justify-center py-24 gap-3">
      <Icon name="ph:spinner-gap" class="w-9 h-9 text-primary animate-spin" />
      <p class="text-sm text-textMuted">Chargement de la demande…</p>
    </div>

    <div v-else-if="!req" class="bg-card rounded-card shadow-card p-10 text-center">
      <Icon name="ph:identification-card" class="w-10 h-10 text-textMuted mx-auto" />
      <p class="font-semibold text-text mt-3">Demande introuvable</p>
      <NuxtLink to="/verifications" class="btn-secondary mt-4 inline-flex">Retour aux vérifications</NuxtLink>
    </div>

    <template v-else>
      <!-- En-tête -->
      <div class="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 mb-5">
        <div class="flex items-center gap-3 min-w-0">
          <NuxtLink to="/verifications" class="w-10 h-10 rounded-xl bg-card shadow-card flex items-center justify-center text-textLight hover:text-primary shrink-0" title="Retour à la liste">
            <Icon name="ph:arrow-left" class="w-5 h-5" />
          </NuxtLink>
          <div class="min-w-0">
            <h1 class="text-2xl sm:text-3xl text-text truncate">{{ nom }}</h1>
            <p class="text-sm text-textMuted">Demande envoyée le {{ dateLongue(req.created_at) }}</p>
          </div>
          <TableBadge :tone="statut.tone" class="shrink-0">{{ statut.label }}</TableBadge>
        </div>
        <div class="flex items-center gap-2 self-start lg:self-auto">
          <span v-if="restantes" class="text-sm text-textMuted">{{ restantes }} autre{{ restantes > 1 ? 's' : '' }} à examiner</span>
          <button v-if="suivante" class="btn-secondary" @click="navigateTo(`/verifications/${suivante.id}`)">
            Demande suivante <Icon name="ph:arrow-right" class="w-4 h-4" />
          </button>
        </div>
      </div>

      <!-- Étapes -->
      <ol class="grid grid-cols-3 gap-2 mb-5 text-xs sm:text-sm">
        <li v-for="(e, i) in ETAPES" :key="e" class="rounded-xl px-3 py-2 font-semibold flex items-center gap-2" :class="i <= etapeCourante ? 'bg-primary-light text-primary' : 'bg-card text-textMuted shadow-card'">
          <span class="w-6 h-6 rounded-full flex items-center justify-center text-xs shrink-0" :class="i < etapeCourante ? 'bg-primary text-white' : 'bg-white border border-current'">
            <Icon v-if="i < etapeCourante" name="ph:check-bold" class="w-3.5 h-3.5" /><template v-else>{{ i + 1 }}</template>
          </span>
          <span class="truncate">{{ e }}</span>
        </li>
      </ol>

      <div class="grid grid-cols-1 xl:grid-cols-3 gap-5 items-start">
        <!-- Documents -->
        <section class="xl:col-span-2 bg-card rounded-card shadow-card overflow-hidden" aria-labelledby="titre-docs">
          <div class="px-5 py-4 border-b border-border flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 id="titre-docs" class="text-base font-bold text-text">Documents</h2>
              <p class="text-xs text-textMuted">Cliquez pour agrandir · « Comparer » met le selfie et la pièce côte à côte.</p>
            </div>
            <button class="btn-secondary" :disabled="!docUrl('selfie') || !docUrl('id_front')" @click="ouvrirComparaison">
              <Icon name="ph:columns" class="w-4 h-4" /> Comparer
            </button>
          </div>
          <div class="p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <figure v-for="d in DOCUMENTS" :key="d.cle" class="rounded-2xl border border-border overflow-hidden bg-background">
              <button
                v-if="docUrl(d.cle)"
                type="button"
                class="block w-full aspect-[4/3] bg-gray-100 relative group"
                :aria-label="`Agrandir : ${d.titre}`"
                @click="ouvrirVisionneuse(d.cle)"
              >
                <img :src="docUrl(d.cle)!" :alt="d.titre" class="w-full h-full object-contain" loading="lazy" @load="vus.add(d.cle)">
                <span class="absolute inset-0 bg-black/0 group-hover:bg-black/25 transition flex items-center justify-center">
                  <Icon name="ph:magnifying-glass-plus-bold" class="w-8 h-8 text-white opacity-0 group-hover:opacity-100 transition" />
                </span>
              </button>
              <div v-else class="aspect-[4/3] flex flex-col items-center justify-center text-textMuted gap-2">
                <Icon name="ph:image-broken" class="w-8 h-8" />
                <span class="text-sm">Non fourni</span>
              </div>
              <figcaption class="px-3.5 py-2.5 flex items-center justify-between gap-2 border-t border-border bg-card">
                <span class="text-sm font-semibold text-text">{{ d.titre }}</span>
                <span v-if="qualiteDe(d.cle)" class="text-xs font-semibold" :class="couleurTon(pireTon(qualiteDe(d.cle)!.constats))">{{ resumeQualite(qualiteDe(d.cle)!.constats) }}</span>
              </figcaption>
            </figure>
          </div>
        </section>

        <div class="space-y-5">
          <!-- Personne -->
          <section class="bg-card rounded-card shadow-card p-5" aria-label="Compte">
            <div class="flex items-center gap-3">
              <img v-if="req.user_details?.avatar" :src="getMediaUrl(req.user_details.avatar)" alt="" class="w-14 h-14 rounded-2xl object-cover border border-border">
              <div v-else class="w-14 h-14 rounded-2xl bg-primary-light text-primary font-display text-xl flex items-center justify-center">{{ nom.charAt(0).toUpperCase() }}</div>
              <div class="min-w-0">
                <p class="font-bold text-text truncate">{{ nom }}</p>
                <p class="text-sm text-textMuted">{{ req.user_details?.phone }}</p>
              </div>
            </div>
            <dl class="mt-4 rounded-2xl border border-border divide-y divide-border/70 text-sm">
              <div class="flex justify-between gap-3 px-3.5 py-2"><dt class="text-textLight">E-mail</dt><dd class="font-medium text-text truncate">{{ req.user_details?.email || '—' }}</dd></div>
              <div class="flex justify-between gap-3 px-3.5 py-2"><dt class="text-textLight">Inscrit le</dt><dd class="font-medium text-text">{{ req.user_details?.created_at ? dateLongue(req.user_details.created_at) : '—' }}</dd></div>
              <div class="flex justify-between gap-3 px-3.5 py-2"><dt class="text-textLight">Trajets</dt><dd class="font-medium text-text">{{ req.user_details?.rides_count ?? 0 }}</dd></div>
              <div class="flex justify-between gap-3 px-3.5 py-2"><dt class="text-textLight">Documents</dt><dd class="font-medium text-text">{{ nbDocuments }} / 4</dd></div>
            </dl>
          </section>

          <!-- Aide automatique -->
          <section class="bg-card rounded-card shadow-card overflow-hidden" aria-labelledby="titre-aide">
            <div class="px-5 py-4 border-b border-border flex items-center justify-between gap-3">
              <div>
                <h2 id="titre-aide" class="text-base font-bold text-text flex items-center gap-2"><Icon name="ph:sparkle-fill" class="w-4 h-4 text-primary" /> Aide à la vérification</h2>
                <p class="text-xs text-textMuted">Analyse faite dans votre navigateur : les documents ne sont envoyés nulle part.</p>
              </div>
            </div>
            <div class="p-5 space-y-4">
              <button v-if="!aide.resultat.value && !aide.enCours.value" class="btn-primary w-full" @click="lancerAnalyse">
                <Icon name="ph:magic-wand" class="w-4 h-4" /> Analyser les documents
              </button>
              <div v-if="aide.enCours.value" class="flex items-center gap-3 text-sm text-textLight">
                <Icon name="ph:spinner-gap" class="w-5 h-5 animate-spin text-primary shrink-0" /> {{ aide.etape.value }}
              </div>
              <p v-if="aide.erreur.value" class="text-sm text-error">{{ aide.erreur.value }}</p>

              <template v-if="aide.resultat.value">
                <div v-for="bloc in blocsAide" :key="bloc.titre">
                  <h3 class="text-xs font-semibold text-textMuted mb-1.5">{{ bloc.titre }}</h3>
                  <ul class="space-y-1.5">
                    <li v-for="(c, i) in bloc.constats" :key="i" class="flex items-start gap-2 text-sm">
                      <Icon :name="iconeTon(c.ton)" class="w-4 h-4 shrink-0 mt-0.5" :class="couleurTon(c.ton)" />
                      <span><span class="font-semibold text-text">{{ c.libelle }}</span><span v-if="c.detail" class="text-textMuted"> — {{ c.detail }}</span></span>
                    </li>
                  </ul>
                </div>
                <details v-if="aide.resultat.value.texteLu" class="text-xs">
                  <summary class="cursor-pointer text-primary font-semibold">Texte lu sur la pièce</summary>
                  <pre class="mt-2 whitespace-pre-wrap rounded-xl bg-background border border-border p-3 text-textLight max-h-48 overflow-y-auto">{{ aide.resultat.value.texteLu }}</pre>
                </details>
                <p class="text-xs text-textMuted flex items-start gap-1.5">
                  <Icon name="ph:info" class="w-4 h-4 shrink-0" /> Ce sont des indications : regardez toujours les documents avant de décider.
                </p>
                <button class="text-sm font-semibold text-primary hover:underline" @click="lancerAnalyse">Relancer l'analyse</button>
              </template>
            </div>
          </section>

          <!-- Décision -->
          <section class="bg-card rounded-card shadow-card overflow-hidden" aria-labelledby="titre-decision">
            <div class="px-5 py-4 border-b border-border">
              <h2 id="titre-decision" class="text-base font-bold text-text">Décision</h2>
              <p class="text-xs text-textMuted">{{ req.status === 'pending' ? 'Cochez ce que vous avez vérifié, puis décidez.' : 'Cette demande a déjà été traitée.' }}</p>
            </div>
            <div class="p-5 space-y-4">
              <template v-if="req.status === 'pending'">
                <fieldset class="space-y-2">
                  <legend class="sr-only">Contrôles</legend>
                  <label v-for="c in CONTROLES" :key="c.cle" class="flex items-start gap-2.5 text-sm cursor-pointer">
                    <input v-model="controles[c.cle]" type="checkbox" class="mt-0.5 w-4 h-4 rounded border-border text-primary focus:ring-primary">
                    <span class="text-text">{{ c.libelle }}</span>
                  </label>
                </fieldset>
                <div class="flex flex-col gap-2">
                  <button class="btn-primary w-full !bg-success hover:!bg-success/90" :disabled="!tousCoches || actionPending" :title="tousCoches ? '' : 'Cochez d’abord tous les contrôles'" @click="mode = 'approuver'">
                    <Icon name="ph:check-circle-bold" class="w-4 h-4" /> Approuver l'identité
                  </button>
                  <button class="btn-secondary w-full !text-error hover:!border-error/40" :disabled="actionPending" @click="mode = 'rejeter'">
                    <Icon name="ph:x-circle-bold" class="w-4 h-4" /> Rejeter la demande
                  </button>
                  <p v-if="!tousCoches" class="text-xs text-textMuted text-center">L'approbation se débloque quand tous les contrôles sont cochés.</p>
                </div>
              </template>
              <div v-else class="flex items-center gap-3 rounded-2xl p-4" :class="req.status === 'approved' ? 'bg-success-light' : 'bg-error-light'">
                <Icon :name="req.status === 'approved' ? 'ph:seal-check-fill' : 'ph:x-circle-fill'" class="w-7 h-7 shrink-0" :class="req.status === 'approved' ? 'text-success' : 'text-error'" />
                <div>
                  <p class="font-bold" :class="req.status === 'approved' ? 'text-success' : 'text-error'">{{ req.status === 'approved' ? 'Identité vérifiée' : 'Demande rejetée' }}</p>
                  <p class="text-xs text-textLight">Le {{ dateLongue(req.updated_at) }}</p>
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>
    </template>

    <!-- Visionneuse : zoom, rotation, comparaison -->
    <Teleport to="body">
      <div v-if="visionneuse.ouverte" class="fixed inset-0 z-[100] bg-black/90 flex flex-col" role="dialog" aria-label="Documents agrandis" @keydown.esc="visionneuse.ouverte = false">
        <div class="flex items-center justify-between gap-2 px-4 py-3 text-white">
          <p class="font-semibold truncate">{{ visionneuse.cles.map((c) => titreDe(c)).join('  ↔  ') }}</p>
          <div class="flex items-center gap-1.5">
            <button class="vis-btn" title="Dézoomer" @click="visionneuse.zoom = Math.max(0.5, visionneuse.zoom - 0.25)"><Icon name="ph:magnifying-glass-minus" class="w-5 h-5" /></button>
            <span class="text-sm tabular-nums w-12 text-center">{{ Math.round(visionneuse.zoom * 100) }} %</span>
            <button class="vis-btn" title="Zoomer" @click="visionneuse.zoom = Math.min(4, visionneuse.zoom + 0.25)"><Icon name="ph:magnifying-glass-plus" class="w-5 h-5" /></button>
            <button class="vis-btn" title="Pivoter" @click="visionneuse.rotation = (visionneuse.rotation + 90) % 360"><Icon name="ph:arrow-clockwise" class="w-5 h-5" /></button>
            <button class="vis-btn" title="Fermer" @click="visionneuse.ouverte = false"><Icon name="ph:x" class="w-5 h-5" /></button>
          </div>
        </div>
        <div class="flex-1 grid gap-2 p-2 min-h-0" :class="visionneuse.cles.length > 1 ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'">
          <div v-for="c in visionneuse.cles" :key="c" class="overflow-auto flex items-center justify-center rounded-xl bg-black/40 min-h-0">
            <img
              :src="docUrl(c)!"
              :alt="titreDe(c)"
              class="max-w-none transition-transform"
              :style="{ transform: `scale(${visionneuse.zoom}) rotate(${visionneuse.rotation}deg)`, maxHeight: visionneuse.cles.length > 1 ? '70vh' : '80vh' }"
            >
          </div>
        </div>
      </div>
    </Teleport>

    <!-- Approuver -->
    <Teleport to="body">
      <div v-if="mode === 'approuver'" class="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4" @click.self="mode = null">
        <div class="bg-card rounded-2xl shadow-2xl w-full max-w-md p-6" role="dialog" aria-labelledby="titre-approuver">
          <h3 id="titre-approuver" class="text-lg font-bold text-text flex items-center gap-2"><Icon name="ph:seal-check-fill" class="w-6 h-6 text-success" /> Approuver l'identité de {{ nom }} ?</h3>
          <p class="text-sm text-textLight mt-1.5">Le compte devient « vérifié » et la personne est prévenue.</p>
          <label for="msg-approuver" class="block text-sm font-semibold text-text mt-4 mb-1.5">Message pour la personne (facultatif)</label>
          <textarea id="msg-approuver" v-model="message" rows="2" class="w-full px-4 py-3 rounded-xl border border-border bg-background text-sm focus:outline-none focus:ring-4 focus:ring-primary/10" placeholder="Ex. : Bienvenue, votre compte est vérifié !"></textarea>
          <div class="flex flex-col-reverse sm:flex-row gap-2 mt-5">
            <button class="btn-secondary flex-1" @click="mode = null">Annuler</button>
            <button class="btn-primary flex-1 !bg-success hover:!bg-success/90" :disabled="actionPending" @click="decider('approve')">
              <Icon :name="actionPending ? 'ph:spinner-gap' : 'ph:check-bold'" class="w-4 h-4" :class="{ 'animate-spin': actionPending }" /> Approuver
            </button>
          </div>
        </div>
      </div>
    </Teleport>

    <!-- Rejeter -->
    <Teleport to="body">
      <div v-if="mode === 'rejeter'" class="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4" @click.self="mode = null">
        <div class="bg-card rounded-2xl shadow-2xl w-full max-w-lg p-6" role="dialog" aria-labelledby="titre-rejeter">
          <h3 id="titre-rejeter" class="text-lg font-bold text-text flex items-center gap-2"><Icon name="ph:x-circle-fill" class="w-6 h-6 text-error" /> Rejeter la demande de {{ nom }} ?</h3>
          <p class="text-sm text-textLight mt-1.5">La personne reçoit votre motif et peut renvoyer ses documents.</p>
          <p class="text-sm font-semibold text-text mt-4 mb-2">Motifs fréquents</p>
          <div class="flex flex-wrap gap-2">
            <button v-for="m in MOTIFS" :key="m" type="button" class="px-3 py-1.5 rounded-full text-xs font-semibold border transition" :class="motifsChoisis.includes(m) ? 'bg-error text-white border-error' : 'bg-background border-border text-textLight hover:border-error/40'" @click="basculerMotif(m)">{{ m }}</button>
          </div>
          <label for="msg-rejeter" class="block text-sm font-semibold text-text mt-4 mb-1.5">Précision (facultatif)</label>
          <textarea id="msg-rejeter" v-model="message" rows="2" class="w-full px-4 py-3 rounded-xl border border-border bg-background text-sm focus:outline-none focus:ring-4 focus:ring-error/10" placeholder="Ex. : refaites la photo du verso en pleine lumière."></textarea>
          <p v-if="erreurRejet" class="text-sm text-error mt-2">{{ erreurRejet }}</p>
          <div class="rounded-xl bg-background border border-border p-3 mt-3 text-xs text-textLight">
            <span class="font-semibold text-text">Message envoyé :</span> {{ motifFinal || '—' }}
          </div>
          <div class="flex flex-col-reverse sm:flex-row gap-2 mt-5">
            <button class="btn-secondary flex-1" @click="mode = null">Annuler</button>
            <button class="btn-danger flex-1" :disabled="actionPending" @click="decider('reject')">
              <Icon :name="actionPending ? 'ph:spinner-gap' : 'ph:x-bold'" class="w-4 h-4" :class="{ 'animate-spin': actionPending }" /> Rejeter
            </button>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, watch } from 'vue'
import { useAideVerification, type Constat, type Ton } from '~/composables/useAideVerification'

const route = useRoute()
const { fetchApi } = useApi()
const { fetchAll } = useFetchAll()
const aide = useAideVerification()

const ETAPES = ['Regarder les documents', 'Contrôler', 'Décider']
const DOCUMENTS = [
  { cle: 'selfie', titre: 'Selfie' },
  { cle: 'selfie_id', titre: 'Selfie avec la pièce' },
  { cle: 'id_front', titre: 'Pièce — recto' },
  { cle: 'id_back', titre: 'Pièce — verso' },
]
const CONTROLES = [
  { cle: 'visage', libelle: 'Le visage du selfie est celui de la photo de la pièce' },
  { cle: 'lisible', libelle: 'La pièce est lisible et complète (recto et verso)' },
  { cle: 'nom', libelle: 'Le nom sur la pièce correspond à celui du compte' },
  { cle: 'validite', libelle: "La pièce n'est pas expirée" },
  { cle: 'reel', libelle: 'Les photos sont des vraies photos (pas des photos d’écran ou de photocopie)' },
]
const MOTIFS = [
  'Photo floue ou illisible',
  'Visage différent de la pièce',
  "Pièce d'identité expirée",
  'Recto ou verso manquant',
  'Nom différent de celui du compte',
  'Selfie non conforme (visage caché, photo d’écran)',
]

const req = ref<any>(null)
const pending = ref(true)
const actionPending = ref(false)
const enAttente = ref<any[]>([])
const vus = reactive(new Set<string>())
const controles = reactive<Record<string, boolean>>({})
const mode = ref<'approuver' | 'rejeter' | null>(null)
const message = ref('')
const motifsChoisis = ref<string[]>([])
const erreurRejet = ref('')
const visionneuse = reactive({ ouverte: false, cles: [] as string[], zoom: 1, rotation: 0 })
const toast = reactive({ show: false, type: 'success' as any, title: '', message: '' })

function showToast(type: string, title: string, msg = '') {
  toast.type = type; toast.title = title; toast.message = msg; toast.show = true
}

const STATUTS: Record<string, { label: string; tone: any }> = {
  pending: { label: 'À examiner', tone: 'warning' },
  approved: { label: 'Identité vérifiée', tone: 'success' },
  rejected: { label: 'Rejetée', tone: 'danger' },
}
const statut = computed(() => STATUTS[req.value?.status] || { label: req.value?.status, tone: 'neutral' })
const nom = computed(() => req.value?.user_details?.full_name || req.value?.user_details?.phone || 'Sans nom')
const docUrl = (cle: string) => (req.value?.[cle] ? getMediaUrl(req.value[cle]) : null)
const titreDe = (cle: string) => DOCUMENTS.find((d) => d.cle === cle)?.titre || cle
const nbDocuments = computed(() => DOCUMENTS.filter((d) => docUrl(d.cle)).length)
const dateLongue = (d: string) => (d ? new Date(d).toLocaleString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—')

const tousCoches = computed(() => CONTROLES.every((c) => controles[c.cle]))
const etapeCourante = computed(() => {
  if (req.value?.status !== 'pending') return 3
  if (tousCoches.value) return 2
  return vus.size >= Math.min(2, nbDocuments.value) || Object.values(controles).some(Boolean) ? 1 : 0
})

const autresEnAttente = computed(() => enAttente.value.filter((r) => r.id !== req.value?.id))
const restantes = computed(() => autresEnAttente.value.length)
const suivante = computed(() => autresEnAttente.value[0] || null)

const motifFinal = computed(() => [motifsChoisis.value.join(' · '), message.value.trim()].filter(Boolean).join('. '))

// ── Aide automatique ────────────────────────────────────────────────────
function lancerAnalyse() {
  aide.analyser(DOCUMENTS.map((d) => ({ ...d, url: docUrl(d.cle) })), req.value?.user_details?.full_name || '')
}
const qualiteDe = (cle: string) => aide.resultat.value?.qualite.find((q) => q.cle === cle) || null
const ORDRE: Ton[] = ['probleme', 'attention', 'info', 'ok']
const pireTon = (c: Constat[]) => ORDRE.find((t) => c.some((x) => x.ton === t)) || 'ok'
const resumeQualite = (c: Constat[]) => {
  const pb = c.find((x) => x.ton === 'probleme') || c.find((x) => x.ton === 'attention')
  return pb ? pb.libelle : 'Photo correcte'
}
const couleurTon = (t: Ton) => ({ ok: 'text-success', attention: 'text-amber-600', probleme: 'text-error', info: 'text-primary' }[t])
const iconeTon = (t: Ton) => ({ ok: 'ph:check-circle-fill', attention: 'ph:warning-fill', probleme: 'ph:x-circle-fill', info: 'ph:info-fill' }[t])
const blocsAide = computed(() => {
  const r = aide.resultat.value
  if (!r) return []
  return [
    { titre: 'Visages', constats: r.visages },
    { titre: 'Texte de la pièce', constats: r.texte },
    { titre: 'Qualité des photos', constats: r.qualite.map((q) => {
      const t = pireTon(q.constats)
      return { libelle: `${q.titre} : ${resumeQualite(q.constats)}`, detail: q.largeur ? `${q.largeur} × ${q.hauteur} px` : '', ton: t }
    }) },
  ].filter((b) => b.constats.length)
})

// ── Visionneuse ─────────────────────────────────────────────────────────
function ouvrirVisionneuse(cle: string) {
  vus.add(cle)
  Object.assign(visionneuse, { ouverte: true, cles: [cle], zoom: 1, rotation: 0 })
}
function ouvrirComparaison() {
  vus.add('selfie'); vus.add('id_front')
  Object.assign(visionneuse, { ouverte: true, cles: ['selfie', 'id_front'], zoom: 1, rotation: 0 })
}

// ── Décision ────────────────────────────────────────────────────────────
function basculerMotif(m: string) {
  motifsChoisis.value = motifsChoisis.value.includes(m) ? motifsChoisis.value.filter((x) => x !== m) : [...motifsChoisis.value, m]
  erreurRejet.value = ''
}

async function decider(action: 'approve' | 'reject') {
  if (action === 'reject' && !motifFinal.value) {
    erreurRejet.value = 'Choisissez au moins un motif ou écrivez une précision.'
    return
  }
  actionPending.value = true
  try {
    await fetchApi(`/verifications/${req.value.id}/${action}/`, { method: 'POST', body: { motif: action === 'reject' ? motifFinal.value : message.value.trim() } })
    showToast('success', action === 'approve' ? 'Identité approuvée' : 'Demande rejetée', `${nom.value} a été prévenu(e).`)
    mode.value = null
    // Demande suivante, ou retour à la liste
    const prochaine = suivante.value
    setTimeout(() => navigateTo(prochaine ? `/verifications/${prochaine.id}` : '/verifications'), 900)
  } catch (e: any) {
    showToast('error', 'Décision non enregistrée', e?.data?.error || e?.data?.detail || 'Réessayez dans un instant.')
  } finally {
    actionPending.value = false
  }
}

// ── Chargement ──────────────────────────────────────────────────────────
async function charger(id: string) {
  pending.value = true
  req.value = null
  vus.clear()
  CONTROLES.forEach((c) => { controles[c.cle] = false })
  message.value = ''
  motifsChoisis.value = []
  aide.resultat.value = null
  try {
    req.value = await fetchApi(`/verifications/${id}/`)
  } catch {
    req.value = null
  } finally {
    pending.value = false
  }
  try {
    const toutes = await fetchAll('/verifications/')
    enAttente.value = toutes.filter((r: any) => r.status === 'pending')
      .sort((a: any, b: any) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime())
  } catch { /* la navigation « suivante » est facultative */ }
}

watch(() => route.params.id, (id) => { if (id) charger(String(id)) }, { immediate: true })
useHead({ title: computed(() => `Vérification · ${nom.value}`) })
</script>

<style scoped>
.vis-btn {
  width: 2.25rem;
  height: 2.25rem;
  border-radius: 0.75rem;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: rgba(255, 255, 255, 0.12);
}
.vis-btn:hover {
  background: rgba(255, 255, 255, 0.22);
}
</style>
