<!--
==========================================================
Fichier :
index.vue (support client)

Description :
Messagerie du support client, comme une application de discussion :
- à gauche, les conversations (recherche, « non lues », aperçu du dernier
  message, pastille du nombre de messages non lus) ;
- à droite, la discussion dans l'ordre (séparateurs de jour, photos qui
  s'agrandissent, positions sur une carte, messages vocaux, fichiers) ;
- réponse au clavier (Entrée envoie, Maj+Entrée va à la ligne), réponses
  rapides, envoi de photo ; messages marqués lus à l'ouverture.
Sur mobile : la liste, puis la discussion en plein écran.
Les nouveaux messages déclenchent aussi une alerte sur toutes les pages
(voir useAlertesSupport et AlertesSupport.vue).

Projet :
Zemy
==========================================================
-->
<template>
  <div class="h-[calc(100vh-7.5rem)] min-h-[520px] bg-card rounded-card shadow-card overflow-hidden flex">
    <ToastNotification :show="toast.show" :type="toast.type" :title="toast.title" :message="toast.message" @close="toast.show = false" />

    <!-- Conversations -->
    <aside class="w-full md:w-[340px] lg:w-[360px] border-r border-border flex flex-col shrink-0" :class="{ 'hidden md:flex': choisie }">
      <div class="p-4 border-b border-border space-y-3">
        <div class="flex items-center justify-between gap-2">
          <div>
            <h1 class="text-xl text-text">Support client</h1>
            <p class="text-xs text-textMuted">{{ nonLus ? `${nonLus} message${nonLus > 1 ? 's' : ''} non lu${nonLus > 1 ? 's' : ''}` : 'Tout est lu' }}</p>
          </div>
          <button
            class="w-9 h-9 rounded-xl flex items-center justify-center border border-border hover:bg-background"
            :class="son ? 'text-primary' : 'text-textMuted'"
            :title="son ? 'Son des alertes activé (cliquer pour couper)' : 'Son des alertes coupé (cliquer pour activer)'"
            :aria-pressed="son"
            @click="basculerSon"
          >
            <Icon :name="son ? 'ph:speaker-high' : 'ph:speaker-slash'" class="w-5 h-5" />
          </button>
        </div>
        <label class="relative block">
          <Icon name="ph:magnifying-glass" class="w-4 h-4 text-textMuted absolute left-3 top-1/2 -translate-y-1/2" />
          <input v-model="recherche" type="search" placeholder="Nom ou téléphone…" class="w-full h-10 pl-9 pr-3 rounded-xl border border-border bg-background text-sm focus:outline-none focus:ring-4 focus:ring-primary/10">
        </label>
        <div class="flex gap-1.5" role="tablist">
          <button v-for="f in FILTRES" :key="f.cle" role="tab" :aria-selected="filtre === f.cle" class="px-3 py-1.5 rounded-full text-xs font-semibold transition" :class="filtre === f.cle ? 'bg-primary text-white' : 'bg-background text-textLight hover:text-primary'" @click="filtre = f.cle">
            {{ f.libelle }}<template v-if="f.cle === 'non_lues' && conversationsNonLues"> ({{ conversationsNonLues }})</template>
          </button>
        </div>
      </div>

      <div class="flex-1 overflow-y-auto">
        <div v-if="!charge" class="p-4 space-y-3">
          <div v-for="i in 5" :key="i" class="flex gap-3 animate-pulse"><div class="w-11 h-11 rounded-full bg-border"></div><div class="flex-1 space-y-2 py-1"><div class="h-3 bg-border rounded w-1/2"></div><div class="h-3 bg-border rounded w-3/4"></div></div></div>
        </div>
        <div v-else-if="!liste.length" class="p-8 text-center">
          <Icon name="ph:chats-circle" class="w-10 h-10 text-textMuted mx-auto" />
          <p class="text-sm font-semibold text-text mt-2">{{ recherche || filtre !== 'toutes' ? 'Aucune conversation ne correspond' : 'Aucune conversation' }}</p>
          <p class="text-xs text-textMuted mt-1">Les messages envoyés depuis l'application arrivent ici.</p>
        </div>
        <button
          v-for="c in liste"
          :key="c.id"
          type="button"
          class="w-full text-left px-4 py-3 flex items-center gap-3 border-b border-border/60 transition"
          :class="choisie?.id === c.id ? 'bg-primary-light/60' : 'hover:bg-background'"
          @click="choisir(c)"
        >
          <div class="relative shrink-0">
            <img v-if="c.participant_1_details?.avatar" :src="getMediaUrl(c.participant_1_details.avatar)" alt="" class="w-11 h-11 rounded-full object-cover">
            <span v-else class="w-11 h-11 rounded-full bg-primary-light text-primary font-bold flex items-center justify-center">{{ nomClient(c).charAt(0).toUpperCase() }}</span>
            <span v-if="c.has_urgent_unread" class="absolute -top-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-error border-2 border-card" title="Urgent"></span>
          </div>
          <div class="min-w-0 flex-1">
            <div class="flex items-baseline justify-between gap-2">
              <p class="text-sm truncate" :class="c.unread_count ? 'font-bold text-text' : 'font-semibold text-text'">{{ nomClient(c) }}</p>
              <span class="text-[11px] shrink-0" :class="c.unread_count ? 'text-primary font-semibold' : 'text-textMuted'">{{ heureCourte(c.last_message?.created_at || c.updated_at) }}</span>
            </div>
            <div class="flex items-center justify-between gap-2 mt-0.5">
              <p class="text-xs truncate" :class="c.unread_count ? 'text-text font-medium' : 'text-textMuted'">
                <template v-if="c.last_message && !estDuClient(c, c.last_message)">Vous : </template>{{ apercuMessage(c.last_message) || 'Nouvelle conversation' }}
              </p>
              <span v-if="c.unread_count" class="min-w-[20px] h-5 px-1.5 rounded-full bg-primary text-white text-[11px] font-bold flex items-center justify-center shrink-0">{{ c.unread_count }}</span>
            </div>
          </div>
        </button>
      </div>
    </aside>

    <!-- Discussion -->
    <section class="flex-1 flex flex-col min-w-0" :class="{ 'hidden md:flex': !choisie }">
      <div v-if="!choisie" class="flex-1 flex flex-col items-center justify-center text-center p-8 bg-background">
        <div class="w-16 h-16 rounded-2xl bg-primary-light flex items-center justify-center"><Icon name="ph:chats-circle-bold" class="w-8 h-8 text-primary" /></div>
        <p class="font-bold text-text mt-4">Choisissez une conversation</p>
        <p class="text-sm text-textMuted mt-1 max-w-xs">Les clients peuvent vous écrire, vous envoyer une photo ou leur position depuis l'application.</p>
      </div>

      <template v-else>
        <header class="px-4 py-3 border-b border-border flex items-center gap-3">
          <button class="md:hidden w-9 h-9 rounded-xl flex items-center justify-center hover:bg-background" title="Retour aux conversations" @click="fermer">
            <Icon name="ph:arrow-left" class="w-5 h-5" />
          </button>
          <img v-if="choisie.participant_1_details?.avatar" :src="getMediaUrl(choisie.participant_1_details.avatar)" alt="" class="w-10 h-10 rounded-full object-cover">
          <span v-else class="w-10 h-10 rounded-full bg-primary-light text-primary font-bold flex items-center justify-center">{{ nomClient(choisie).charAt(0).toUpperCase() }}</span>
          <div class="min-w-0 flex-1">
            <p class="font-bold text-text truncate flex items-center gap-1.5">
              {{ nomClient(choisie) }}
              <Icon v-if="choisie.participant_1_details?.is_verified" name="ph:seal-check-fill" class="w-4 h-4 text-success" title="Identité vérifiée" />
            </p>
            <p class="text-xs text-textMuted truncate">
              <a v-if="choisie.participant_1_details?.phone" :href="`tel:${choisie.participant_1_details.phone}`" class="hover:text-primary">{{ choisie.participant_1_details.phone }}</a>
              <template v-if="choisie.participant_1_details?.email"> · {{ choisie.participant_1_details.email }}</template>
            </p>
          </div>
          <a v-if="choisie.participant_1_details?.phone" :href="`tel:${choisie.participant_1_details.phone}`" class="w-9 h-9 rounded-xl border border-border flex items-center justify-center text-textLight hover:text-primary" title="Appeler">
            <Icon name="ph:phone" class="w-5 h-5" />
          </a>
        </header>

        <div ref="zoneMessages" class="flex-1 overflow-y-auto bg-background px-3 sm:px-6 py-4" @scroll="surDefilement">
          <div v-if="chargementMessages" class="h-full flex items-center justify-center"><Icon name="ph:spinner-gap" class="w-7 h-7 text-primary animate-spin" /></div>
          <div v-else-if="!messages.length" class="h-full flex items-center justify-center text-sm text-textMuted">Aucun message pour l'instant.</div>
          <template v-else>
            <template v-for="(m, i) in messages" :key="m.id">
              <div v-if="i === 0 || !memeJour(m.created_at, messages[i - 1].created_at)" class="flex justify-center my-3">
                <span class="text-[11px] font-semibold text-textLight bg-card border border-border rounded-full px-3 py-1">{{ jour(m.created_at) }}</span>
              </div>
              <div class="flex mt-1" :class="estDuClient(choisie, m) ? 'justify-start' : 'justify-end'">
                <div
                  class="max-w-[85%] sm:max-w-[70%] rounded-2xl shadow-sm"
                  :class="[
                    estDuClient(choisie, m) ? 'bg-card border border-border text-text rounded-bl-md' : 'bg-primary text-white rounded-br-md',
                    m.message_type === 'image' || m.message_type === 'location' ? 'p-1.5' : 'px-3.5 py-2',
                  ]"
                >
                  <p v-if="!estDuClient(choisie, m) && (i === 0 || estDuClient(choisie, messages[i - 1]))" class="text-[11px] font-semibold text-white/80 px-1 mb-0.5">
                    {{ m.sender_details?.full_name || 'Support Zemy' }}
                  </p>

                  <button v-if="m.message_type === 'image' && m.attachment_url" type="button" class="block rounded-xl overflow-hidden" @click="photoAgrandie = m.attachment_url">
                    <img :src="getMediaUrl(m.attachment_url)" alt="Photo envoyée" class="max-h-72 max-w-full object-cover">
                  </button>

                  <a
                    v-else-if="m.message_type === 'location' && m.location_lat != null"
                    :href="`https://www.google.com/maps/search/?api=1&query=${m.location_lat},${m.location_lng}`"
                    target="_blank"
                    rel="noopener"
                    class="block w-64 max-w-full rounded-xl overflow-hidden"
                  >
                    <img v-if="carteStatique(m.location_lat, m.location_lng)" :src="carteStatique(m.location_lat, m.location_lng, 520, 260)" alt="Carte de la position" class="w-full h-32 object-cover bg-gray-100">
                    <span class="block px-2.5 py-2" :class="estDuClient(choisie, m) ? 'bg-background' : 'bg-white/10'">
                      <span class="flex items-center gap-1 text-sm font-semibold"><Icon name="ph:map-pin-fill" class="w-4 h-4" /> Position partagée</span>
                      <span class="block text-xs opacity-80 truncate">{{ m.content && m.content !== 'Position partagée' && m.content !== 'Ma position actuelle' ? m.content : `${Number(m.location_lat).toFixed(5)}, ${Number(m.location_lng).toFixed(5)}` }}</span>
                      <span class="block text-xs font-bold mt-0.5">Ouvrir dans Google Maps</span>
                    </span>
                  </a>

                  <audio v-else-if="m.message_type === 'audio' && m.attachment_url" :src="getMediaUrl(m.attachment_url)" controls class="max-w-[240px]"></audio>

                  <a v-else-if="m.message_type === 'file' && m.attachment_url" :href="getMediaUrl(m.attachment_url)" target="_blank" rel="noopener" class="flex items-center gap-2 text-sm font-semibold underline">
                    <Icon name="ph:paperclip" class="w-4 h-4" /> Ouvrir le fichier
                  </a>

                  <p v-if="m.content && m.message_type !== 'location'" class="text-sm leading-relaxed whitespace-pre-wrap break-words" :class="{ 'px-1.5 pt-1.5': m.message_type === 'image' }">{{ m.content }}</p>

                  <p class="text-[10px] mt-0.5 text-right flex items-center justify-end gap-1" :class="estDuClient(choisie, m) ? 'text-textMuted' : 'text-white/75'">
                    {{ heure(m.created_at) }}
                    <Icon v-if="!estDuClient(choisie, m)" :name="m.is_read ? 'ph:checks-bold' : 'ph:check-bold'" class="w-3.5 h-3.5" :title="m.is_read ? 'Lu par le client' : 'Envoyé'" />
                  </p>
                </div>
              </div>
            </template>
          </template>
        </div>

        <button v-if="nouveauxEnBas" class="self-center -mt-12 mb-2 z-10 btn-primary !h-8 !px-3 text-xs" @click="allerEnBas(true)">
          <Icon name="ph:arrow-down" class="w-4 h-4" /> Nouveaux messages
        </button>

        <!-- Réponse -->
        <footer class="border-t border-border p-3 space-y-2">
          <div class="flex gap-1.5 overflow-x-auto pb-0.5" aria-label="Réponses rapides">
            <button v-for="r in REPONSES_RAPIDES" :key="r" type="button" class="shrink-0 px-3 py-1.5 rounded-full bg-background border border-border text-xs text-textLight hover:text-primary hover:border-primary/40" @click="inserer(r)">{{ r }}</button>
          </div>
          <div class="flex items-end gap-2">
            <label class="w-10 h-10 rounded-xl border border-border flex items-center justify-center text-textLight hover:text-primary cursor-pointer shrink-0" title="Envoyer une photo">
              <Icon name="ph:image" class="w-5 h-5" />
              <input type="file" accept="image/*" class="sr-only" :disabled="envoiEnCours" @change="envoyerPhoto">
            </label>
            <textarea
              ref="champ"
              v-model="texte"
              rows="1"
              placeholder="Écrire une réponse…"
              title="Entrée pour envoyer, Maj + Entrée pour aller à la ligne"
              class="flex-1 min-h-[40px] max-h-36 px-3.5 py-2.5 rounded-xl border border-border bg-background text-sm resize-none focus:outline-none focus:ring-4 focus:ring-primary/10"
              @keydown.enter.exact.prevent="envoyer"
              @input="ajusterHauteur"
            ></textarea>
            <button class="btn-primary !h-10 !w-10 !px-0 shrink-0" :disabled="!texte.trim() || envoiEnCours" title="Envoyer" @click="envoyer">
              <Icon :name="envoiEnCours ? 'ph:spinner-gap' : 'ph:paper-plane-right-fill'" class="w-5 h-5" :class="{ 'animate-spin': envoiEnCours }" />
            </button>
          </div>
        </footer>
      </template>
    </section>

    <!-- Photo agrandie -->
    <Teleport to="body">
      <div v-if="photoAgrandie" class="fixed inset-0 z-[100] bg-black/90 flex items-center justify-center p-4" @click="photoAgrandie = null">
        <img :src="getMediaUrl(photoAgrandie)" alt="Photo envoyée" class="max-w-full max-h-full object-contain rounded-xl">
        <button class="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/15 text-white flex items-center justify-center" title="Fermer"><Icon name="ph:x" class="w-5 h-5" /></button>
      </div>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { useAlertesSupport, apercuMessage, nomClient } from '~/composables/useAlertesSupport'

definePageMeta({ layout: 'default' })
useHead({ title: 'Support client' })

const route = useRoute()
const router = useRouter()
const { fetchApi } = useApi()
const { carteStatique } = useGoogleMaps()
const { conversations, charge, nonLus, son, basculerSon, rafraichir, conversationOuverte, pageSupport, alertes } = useAlertesSupport()

const FILTRES = [{ cle: 'toutes', libelle: 'Toutes' }, { cle: 'non_lues', libelle: 'Non lues' }]
const REPONSES_RAPIDES = [
  'Bonjour, merci de votre message. Comment pouvons-nous vous aider ?',
  'Pouvez-vous nous envoyer une capture d’écran ou une photo du reçu ?',
  'Nous vérifions et revenons vers vous dans quelques minutes.',
  'C’est réglé de notre côté. Bonne route avec Zemy !',
]

const recherche = ref('')
const filtre = ref('toutes')
const choisieId = ref<string | null>((route.query.conv as string) || null)
const messages = ref<any[]>([])
const chargementMessages = ref(false)
const texte = ref('')
const envoiEnCours = ref(false)
const photoAgrandie = ref<string | null>(null)
const nouveauxEnBas = ref(false)
const zoneMessages = ref<HTMLElement | null>(null)
const champ = ref<HTMLTextAreaElement | null>(null)
const toast = reactive({ show: false, type: 'success' as any, title: '', message: '' })
let minuterieMessages: ReturnType<typeof setInterval> | null = null

function showToast(type: string, title: string, msg = '') {
  toast.type = type; toast.title = title; toast.message = msg; toast.show = true
}

const choisie = computed(() => conversations.value.find((c) => c.id === choisieId.value) || null)
const conversationsNonLues = computed(() => conversations.value.filter((c) => c.unread_count > 0).length)
const liste = computed(() => {
  const q = recherche.value.trim().toLowerCase()
  return conversations.value.filter((c) =>
    (filtre.value === 'toutes' || c.unread_count > 0)
    && (!q || `${nomClient(c)} ${c.participant_1_details?.phone || ''} ${c.participant_1_details?.email || ''}`.toLowerCase().includes(q)))
})

const estDuClient = (c: any, m: any) => String(m?.sender_details?.id || m?.sender || '') === String(c?.participant_1_details?.id || c?.participant_1 || '')
const heure = (d: string) => (d ? new Date(d).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : '')
const memeJour = (a: string, b: string) => new Date(a).toDateString() === new Date(b).toDateString()
function jour(d: string) {
  const date = new Date(d)
  const auj = new Date()
  const hier = new Date(); hier.setDate(auj.getDate() - 1)
  if (date.toDateString() === auj.toDateString()) return "Aujourd'hui"
  if (date.toDateString() === hier.toDateString()) return 'Hier'
  return date.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
}
function heureCourte(d?: string) {
  if (!d) return ''
  const date = new Date(d)
  const hier = new Date(); hier.setDate(hier.getDate() - 1)
  if (date.toDateString() === new Date().toDateString()) return heure(d)
  if (date.toDateString() === hier.toDateString()) return 'Hier'
  return date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })
}

// ── Défilement ──────────────────────────────────────────────────────────
const enBas = () => !zoneMessages.value || zoneMessages.value.scrollHeight - zoneMessages.value.scrollTop - zoneMessages.value.clientHeight < 120
async function allerEnBas(doux = false) {
  await nextTick()
  zoneMessages.value?.scrollTo({ top: zoneMessages.value.scrollHeight, behavior: doux ? 'smooth' : 'auto' })
  nouveauxEnBas.value = false
}
function surDefilement() {
  if (enBas()) nouveauxEnBas.value = false
}

// ── Messages ────────────────────────────────────────────────────────────
async function marquerLus(id: string) {
  try {
    await fetchApi(`/messages/${id}/mark-read/`, { method: 'POST' })
    const c = conversations.value.find((x) => x.id === id)
    if (c) c.unread_count = 0
  } catch { /* sans gravité */ }
}

async function chargerMessages(initial = false) {
  const id = choisieId.value
  if (!id) return
  try {
    const data: any = await fetchApi(`/messages/?conversation=${id}`)
    if (id !== choisieId.value) return
    const recus: any[] = (Array.isArray(data) ? data : data?.results || [])
      .sort((a: any, b: any) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime())
    const avant = messages.value.length
    const etaitEnBas = enBas()
    const nouveauDuClient = recus.length > avant && recus.slice(avant).some((m) => estDuClient(choisie.value, m))
    messages.value = recus
    if (initial || etaitEnBas) allerEnBas(!initial)
    else if (recus.length > avant) nouveauxEnBas.value = true
    if (initial || nouveauDuClient) marquerLus(id)
  } catch { /* nouvel essai au prochain passage */ }
}

async function choisir(c: any) {
  if (choisieId.value === c.id) return
  choisieId.value = c.id
  router.replace({ query: { ...route.query, conv: c.id } })
}

function fermer() {
  choisieId.value = null
  router.replace({ query: {} })
}

watch(choisieId, async (id) => {
  conversationOuverte.value = id
  if (minuterieMessages) clearInterval(minuterieMessages)
  messages.value = []
  nouveauxEnBas.value = false
  if (!id) return
  // Les alertes de cette conversation n'ont plus lieu d'être
  alertes.value = alertes.value.filter((a) => a.conversationId !== id)
  chargementMessages.value = true
  await chargerMessages(true)
  chargementMessages.value = false
  // Les messages ne sont affichés qu'une fois le chargement fini : on descend alors au dernier
  await nextTick()
  requestAnimationFrame(() => allerEnBas())
  minuterieMessages = setInterval(() => chargerMessages(false), 4000)
  nextTick(() => champ.value?.focus())
}, { immediate: true })

// Alerte « Répondre » cliquée alors que la page est déjà ouverte
watch(() => route.query.conv, (conv) => { if (conv && conv !== choisieId.value) choisieId.value = String(conv) })

// ── Envoi ───────────────────────────────────────────────────────────────
function ajusterHauteur() {
  const el = champ.value
  if (!el) return
  el.style.height = 'auto'
  el.style.height = `${Math.min(el.scrollHeight, 144)}px`
}
function inserer(r: string) {
  texte.value = texte.value.trim() ? `${texte.value.trim()} ${r}` : r
  nextTick(() => { ajusterHauteur(); champ.value?.focus() })
}

async function envoyer() {
  const contenu = texte.value.trim()
  if (!contenu || !choisieId.value || envoiEnCours.value) return
  envoiEnCours.value = true
  try {
    await fetchApi('/messages/', { method: 'POST', body: { conversation: choisieId.value, content: contenu, message_type: 'text' } })
    texte.value = ''
    nextTick(ajusterHauteur)
    await chargerMessages(false)
    allerEnBas(true)
    rafraichir()
  } catch (e: any) {
    showToast('error', 'Message non envoyé', e?.data?.error || 'Vérifiez votre connexion puis réessayez.')
  } finally {
    envoiEnCours.value = false
  }
}

async function envoyerPhoto(ev: Event) {
  const input = ev.target as HTMLInputElement
  const fichier = input.files?.[0]
  input.value = ''
  if (!fichier || !choisieId.value) return
  if (fichier.size > 10 * 1024 * 1024) return showToast('error', 'Photo trop lourde', '10 Mo au maximum.')
  envoiEnCours.value = true
  try {
    const form = new FormData()
    form.append('conversation', choisieId.value)
    form.append('message_type', 'image')
    form.append('content', texte.value.trim())
    const ext = (fichier.name.split('.').pop() || 'jpg').toLowerCase()
    form.append('attachment', fichier, /^(jpe?g|png|webp|gif|heic|heif)$/.test(ext) ? fichier.name : `${fichier.name}.jpg`)
    await fetchApi('/messages/', { method: 'POST', body: form })
    texte.value = ''
    await chargerMessages(false)
    allerEnBas(true)
    rafraichir()
  } catch (e: any) {
    showToast('error', 'Photo non envoyée', e?.data?.attachment?.[0] || e?.data?.error || 'Réessayez dans un instant.')
  } finally {
    envoiEnCours.value = false
  }
}

onMounted(() => {
  pageSupport.value = true
  rafraichir()
})
onBeforeUnmount(() => {
  pageSupport.value = false
  conversationOuverte.value = null
  if (minuterieMessages) clearInterval(minuterieMessages)
})
</script>
