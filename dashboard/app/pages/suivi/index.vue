<!--
==========================================================
Fichier :
index.vue (suivi en direct)

Description :
Suivi en direct des trajets : à gauche, les trajets en cours (conducteur,
passagers, vitesse) ; à droite, la carte avec la photo de chaque personne à
sa position réelle, actualisée toutes les 4 secondes et déplacée en douceur.
Clic sur une personne : sa fiche (téléphone, trajet, fraîcheur de la
position). « ?user=<id> » centre directement la carte sur un utilisateur.

Les positions ne sont partagées que pendant un trajet en cours.

Projet :
Zemy
==========================================================
-->
<template>
  <div class="pb-10">
    <div class="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 mb-5">
      <div>
        <h1 class="text-2xl sm:text-3xl text-text">Suivi en direct</h1>
        <p class="text-sm text-textMuted mt-0.5">{{ sousTitre }}</p>
      </div>
      <div
        class="self-start sm:self-auto inline-flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-bold"
        :class="erreurReseau ? 'bg-warning-light border-amber-200 text-amber-800' : 'bg-secondary-light border-emerald-100 text-secondary-dark'"
      >
        <span class="relative flex h-2.5 w-2.5">
          <span v-if="!erreurReseau" class="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-500 opacity-60"></span>
          <span class="relative inline-flex rounded-full h-2.5 w-2.5" :class="erreurReseau ? 'bg-amber-500' : 'bg-emerald-500'"></span>
        </span>
        {{ erreurReseau ? 'Connexion perdue, nouvel essai…' : `En direct · ${libelleMaj}` }}
      </div>
    </div>

    <div class="grid gap-4 lg:grid-cols-[360px_minmax(0,1fr)]">
      <!-- Trajets en cours -->
      <aside class="bg-card rounded-card shadow-card overflow-hidden flex flex-col lg:h-[calc(100vh-200px)] min-h-[320px]">
        <div class="p-4 border-b border-border">
          <label class="relative block">
            <Icon name="ph:magnifying-glass" class="w-4 h-4 text-textMuted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              v-model="recherche"
              type="search"
              placeholder="Ville, conducteur, passager…"
              class="w-full pl-9 pr-3 py-2.5 rounded-xl border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
            >
          </label>
        </div>

        <div class="flex-1 overflow-y-auto p-3 space-y-2">
          <p v-if="chargement && !trajets.length" class="text-sm text-textMuted p-3">Chargement des trajets en cours…</p>
          <div v-else-if="!trajetsFiltres.length" class="text-center p-6">
            <Icon name="ph:car-simple" class="w-10 h-10 text-textMuted mx-auto" />
            <p class="text-sm font-semibold text-text mt-2">{{ recherche ? 'Aucun trajet ne correspond' : 'Aucun trajet en cours' }}</p>
            <p class="text-xs text-textMuted mt-1">Les trajets apparaissent ici 30 minutes avant le départ.</p>
          </div>

          <button
            v-for="t in trajetsFiltres"
            :key="t.id"
            type="button"
            class="w-full text-left p-3 rounded-2xl border transition"
            :class="trajetChoisi === t.id ? 'border-primary bg-primary-light/50 ring-2 ring-primary/20' : 'border-border bg-card hover:bg-background'"
            @click="choisirTrajet(t.id)"
          >
            <div class="flex items-start justify-between gap-2">
              <p class="text-sm font-bold text-text leading-snug">
                {{ ville(t.depart) }} <span class="text-textMuted">→</span> {{ ville(t.arrivee) }}
              </p>
              <span
                class="shrink-0 text-[11px] font-bold px-2 py-0.5 rounded-full"
                :class="t.statut === 'started' ? 'bg-secondary-light text-secondary-dark' : 'bg-accent-light text-accent-dark'"
              >
                {{ t.statut === 'started' ? 'En route' : `Départ ${t.heure}` }}
              </span>
            </div>

            <div v-for="c in t.participants.filter((p: any) => p.role === 'conducteur')" :key="c.id" class="flex items-center gap-2 mt-2.5">
              <span class="zm-mini" :style="{ borderColor: COULEUR_CONDUCTEUR }">
                <img v-if="c.avatar" :src="c.avatar" alt="">
                <span v-else :style="{ background: COULEUR_CONDUCTEUR }">{{ c.initiales }}</span>
              </span>
              <div class="min-w-0">
                <p class="text-sm font-semibold text-text truncate">{{ c.nom }}</p>
                <p class="text-xs text-textMuted">{{ etatPersonne(c) }}</p>
              </div>
            </div>

            <div v-if="passagers(t).length" class="flex items-center gap-2 mt-2">
              <div class="flex -space-x-2">
                <span v-for="(p, i) in passagers(t).slice(0, 5)" :key="p.id" class="zm-mini zm-mini-petit" :style="{ borderColor: couleurPassager(i) }">
                  <img v-if="p.avatar" :src="p.avatar" alt="">
                  <span v-else :style="{ background: couleurPassager(i) }">{{ p.initiales }}</span>
                </span>
              </div>
              <p class="text-xs text-textMuted">
                {{ passagers(t).length }} passager{{ passagers(t).length > 1 ? 's' : '' }}<template v-if="nbABord(t)"> · {{ nbABord(t) }} à bord</template>
              </p>
            </div>
            <p v-else class="text-xs text-textMuted mt-2">Aucun passager confirmé</p>
          </button>
        </div>
      </aside>

      <!-- Carte -->
      <section class="relative bg-card rounded-card shadow-card overflow-hidden h-[62vh] lg:h-[calc(100vh-200px)] min-h-[420px]">
        <div ref="conteneurCarte" class="absolute inset-0 bg-gray-100"></div>

        <div v-if="carteIndisponible" class="absolute inset-0 z-10 flex items-center justify-center bg-gray-100">
          <p class="max-w-sm px-6 text-center text-sm text-textMuted">{{ carteIndisponible }}</p>
        </div>

        <div v-else-if="!chargement && !nbPositions" class="absolute top-4 left-1/2 -translate-x-1/2 z-10 bg-white/95 rounded-xl shadow-lg border border-border px-4 py-2.5 text-sm text-textLight">
          Aucune position partagée pour le moment.
        </div>

        <!-- Légende -->
        <div class="absolute top-4 left-4 z-10 bg-white/95 backdrop-blur rounded-xl shadow-lg border border-border px-3 py-2 flex items-center gap-3 text-xs text-textLight">
          <span class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-full" :style="{ background: COULEUR_CONDUCTEUR }"></span>Conducteur</span>
          <span class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-full bg-violet-600"></span>Passager</span>
          <span class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-full bg-gray-400"></span>Position ancienne</span>
        </div>

        <!-- Commandes -->
        <div class="absolute right-4 top-4 z-10 flex flex-col gap-2">
          <button type="button" class="zm-bouton-carte" title="Voir tout le monde" @click="toutVoir(true)">
            <Icon name="ph:frame-corners-bold" class="w-5 h-5" />
          </button>
          <button v-if="trajetChoisi" type="button" class="zm-bouton-carte" title="Tous les trajets" @click="choisirTrajet(null)">
            <Icon name="ph:x-bold" class="w-5 h-5" />
          </button>
        </div>

        <!-- Fiche de la personne choisie -->
        <div
          v-if="personne"
          class="absolute left-4 right-4 bottom-4 sm:right-auto sm:w-[360px] z-20 bg-white rounded-2xl shadow-xl border border-border p-4"
        >
          <div class="flex items-start gap-3">
            <span class="zm-mini zm-mini-grand" :style="{ borderColor: personne.couleur }">
              <img v-if="personne.avatar" :src="personne.avatar" alt="">
              <span v-else :style="{ background: personne.couleur }">{{ personne.initiales }}</span>
            </span>
            <div class="min-w-0 flex-1">
              <p class="text-base font-bold text-text truncate">{{ personne.nom }}</p>
              <p class="text-xs text-textMuted">
                {{ personne.role === 'conducteur' ? 'Conducteur' : personne.a_bord ? 'Passager · à bord' : 'Passager · en attente' }}
                · {{ ville(personne.trajet.depart) }} → {{ ville(personne.trajet.arrivee) }}
              </p>
            </div>
            <button type="button" class="text-textMuted hover:text-text" title="Fermer" @click="personneChoisie = null">
              <Icon name="ph:x-bold" class="w-4 h-4" />
            </button>
          </div>
          <dl class="grid grid-cols-2 gap-x-4 gap-y-2 mt-3 text-sm">
            <div>
              <dt class="text-xs text-textMuted">Position</dt>
              <dd class="font-semibold text-text">{{ personne.position ? fraicheur(personne.position) : 'Non partagée' }}</dd>
            </div>
            <div>
              <dt class="text-xs text-textMuted">Vitesse</dt>
              <dd class="font-semibold text-text">{{ personne.position?.vitesse != null ? `${Math.round(personne.position.vitesse)} km/h` : '—' }}</dd>
            </div>
            <div class="col-span-2">
              <dt class="text-xs text-textMuted">Téléphone</dt>
              <dd><a v-if="personne.telephone" :href="`tel:${personne.telephone}`" class="font-semibold text-primary hover:underline">{{ personne.telephone }}</a><span v-else>—</span></dd>
            </div>
          </dl>
          <div v-if="personne.position" class="flex gap-2 mt-3">
            <button type="button" class="btn-secondary flex-1 justify-center" @click="centrerSur(personne)">
              <Icon name="ph:crosshair" class="w-4 h-4" /> Centrer
            </button>
            <a
              class="btn-secondary flex-1 justify-center"
              :href="`https://www.google.com/maps/search/?api=1&query=${personne.position.lat},${personne.position.lng}`"
              target="_blank"
              rel="noopener"
            >
              <Icon name="ph:map-trifold" class="w-4 h-4" /> Google Maps
            </a>
          </div>
        </div>
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'

useHead({ title: 'Suivi en direct' })

const { fetchApi } = useApi()
const { charger } = useGoogleMaps()
const route = useRoute()

const COULEUR_CONDUCTEUR = '#0E8A5F'
const COULEURS_PASSAGERS = ['#7C3AED', '#E11D48', '#D97706', '#0284C7', '#DB2777', '#0F766E', '#9333EA']
const ANCIENNE = 120 // secondes

const trajets = ref<any[]>([])
const chargement = ref(true)
const erreurReseau = ref(false)
const recuLe = ref<number | null>(null)
const maintenant = ref(Date.now())
const recherche = ref('')
const trajetChoisi = ref<string | null>(null)
const personneChoisie = ref<string | null>((route.query.user as string) || null)
const carteIndisponible = ref('')
const conteneurCarte = ref<HTMLElement | null>(null)

let google: any = null
let carte: any = null
let ClasseMarqueur: any = null
const marqueurs = new Map<string, any>()
let premierCadrage = false
let minuterieDonnees: ReturnType<typeof setTimeout> | null = null
let minuterieHorloge: ReturnType<typeof setInterval> | null = null
let actif = true

const couleurPassager = (i: number) => COULEURS_PASSAGERS[i % COULEURS_PASSAGERS.length]
const passagers = (t: any) => t.participants.filter((p: any) => p.role === 'passager')
const nbABord = (t: any) => passagers(t).filter((p: any) => p.a_bord).length
const ville = (lieu: string) => nomLieu(lieu).split(',')[0].trim()

/** Âge réel d'une position, en tenant compte du temps écoulé depuis la réponse du serveur. */
const age = (pos: any) => (pos ? pos.age_secondes + Math.max(0, Math.round((maintenant.value - (recuLe.value || maintenant.value)) / 1000)) : Infinity)
const fraicheur = (pos: any) => {
  const s = age(pos)
  if (s < 15) return "À l'instant"
  if (s < 60) return `Il y a ${s} s`
  return `Il y a ${Math.round(s / 60)} min`
}
const etatPersonne = (p: any) => {
  if (!p.position) return 'Position pas encore partagée'
  const v = p.position.vitesse
  const mouvement = v != null && v >= 5 ? `${Math.round(v)} km/h` : "À l'arrêt"
  return `${mouvement} · ${fraicheur(p.position).toLowerCase()}`
}

const libelleMaj = computed(() => {
  if (!recuLe.value) return 'chargement…'
  const s = Math.round((maintenant.value - recuLe.value) / 1000)
  return s < 5 ? "mis à jour à l'instant" : `mis à jour il y a ${s} s`
})

const nbPositions = computed(() => trajets.value.reduce((n, t) => n + t.participants.filter((p: any) => p.position).length, 0))
const sousTitre = computed(() => {
  const n = trajets.value.length
  const personnes = trajets.value.reduce((s, t) => s + t.participants.length, 0)
  if (!n) return 'Les trajets en cours et la position de chaque personne, en temps réel.'
  return `${n} trajet${n > 1 ? 's' : ''} en cours · ${personnes} personne${personnes > 1 ? 's' : ''} · ${nbPositions.value} position${nbPositions.value > 1 ? 's' : ''} partagée${nbPositions.value > 1 ? 's' : ''}`
})

const trajetsFiltres = computed(() => {
  const q = recherche.value.trim().toLowerCase()
  if (!q) return trajets.value
  return trajets.value.filter((t) =>
    [t.depart, t.arrivee, ...t.participants.map((p: any) => `${p.nom} ${p.telephone || ''}`)].join(' ').toLowerCase().includes(q),
  )
})

/** Toutes les personnes avec leur couleur et leur trajet. */
const personnes = computed(() => {
  const liste: any[] = []
  for (const t of trajets.value) {
    let i = 0
    for (const p of t.participants) {
      liste.push({
        ...p,
        cle: `${t.id}:${p.id}`,
        couleur: p.role === 'conducteur' ? COULEUR_CONDUCTEUR : couleurPassager(i++),
        trajet: t,
      })
    }
  }
  return liste
})

const personne = computed(() => personnes.value.find((p) => p.id === personneChoisie.value) || null)

// ── Données ─────────────────────────────────────────────────────────────
async function chargerDonnees() {
  try {
    const res: any = await fetchApi('/admin/suivi-direct/')
    trajets.value = Array.isArray(res?.trajets) ? res.trajets : []
    recuLe.value = Date.now()
    erreurReseau.value = false
    majCarte()
  } catch {
    erreurReseau.value = true
  } finally {
    chargement.value = false
    if (actif) minuterieDonnees = setTimeout(chargerDonnees, 4000)
  }
}

// ── Carte ───────────────────────────────────────────────────────────────
function creerClasseMarqueur(g: any) {
  return class MarqueurPersonne extends g.maps.OverlayView {
    div: HTMLDivElement
    bulle: HTMLDivElement
    nom: HTMLDivElement
    pos: { lat: number; lng: number } | null = null
    raf = 0
    cleContenu = ''

    constructor(onClic: () => void) {
      super()
      this.div = document.createElement('div')
      this.div.className = 'zm-pm'
      const halo = document.createElement('div')
      halo.className = 'zm-pm-halo'
      this.bulle = document.createElement('div')
      this.bulle.className = 'zm-pm-bulle'
      const pointe = document.createElement('div')
      pointe.className = 'zm-pm-pointe'
      this.nom = document.createElement('div')
      this.nom.className = 'zm-pm-nom'
      this.div.append(halo, this.bulle, pointe, this.nom)
      this.div.addEventListener('click', (e) => { e.stopPropagation(); onClic() })
    }

    onAdd() { this.getPanes().overlayMouseTarget.appendChild(this.div) }
    onRemove() { cancelAnimationFrame(this.raf); this.div.remove() }
    draw() {
      if (!this.pos || !this.getProjection()) return
      const pt = this.getProjection().fromLatLngToDivPixel(new g.maps.LatLng(this.pos.lat, this.pos.lng))
      if (pt) { this.div.style.left = `${pt.x}px`; this.div.style.top = `${pt.y}px` }
    }

    allerA(cible: { lat: number; lng: number }) {
      if (!this.pos) { this.pos = cible; this.draw(); return }
      const depart = { ...this.pos }
      let debut: number | null = null
      cancelAnimationFrame(this.raf)
      const pas = (t: number) => {
        if (debut === null) debut = t
        const k = Math.min(1, (t - debut) / 1200)
        this.pos = { lat: depart.lat + (cible.lat - depart.lat) * k, lng: depart.lng + (cible.lng - depart.lng) * k }
        this.draw()
        if (k < 1) this.raf = requestAnimationFrame(pas)
      }
      this.raf = requestAnimationFrame(pas)
    }

    habiller(p: any, options: { attenue: boolean; ancien: boolean; choisi: boolean }) {
      this.div.className = `zm-pm${options.ancien ? ' zm-ancien' : ''}${options.attenue ? ' zm-attenue' : ''}${options.choisi ? ' zm-choisi' : ''}${p.role === 'conducteur' ? ' zm-conducteur' : ''}`
      this.div.style.setProperty('--zm-couleur', p.couleur)
      const cle = `${p.avatar || ''}|${p.initiales}`
      if (cle !== this.cleContenu) {
        this.cleContenu = cle
        this.bulle.replaceChildren()
        if (p.avatar) {
          const img = document.createElement('img')
          img.alt = ''
          img.onerror = () => { this.bulle.replaceChildren(); this.bulle.textContent = p.initiales }
          img.src = p.avatar
          this.bulle.appendChild(img)
        } else {
          this.bulle.textContent = p.initiales
        }
      }
      const prenom = (p.nom || '').split(' ')[0]
      this.nom.textContent = p.role === 'conducteur'
        ? `${prenom} · conducteur${p.nbABord ? ` · ${p.nbABord} à bord` : ''}`
        : `${prenom}${p.a_bord ? ' · à bord' : ''}`
    }
  }
}

async function initialiserCarte() {
  try {
    google = await charger()
  } catch (e: any) {
    carteIndisponible.value = e?.message || "Carte indisponible."
    return
  }
  if (!conteneurCarte.value) return
  carte = new google.maps.Map(conteneurCarte.value, {
    center: { lat: 8.8, lng: 2.3 },
    zoom: 7,
    minZoom: 6,
    maxZoom: 19,
    mapTypeControl: false,
    streetViewControl: false,
    fullscreenControl: false,
    clickableIcons: false,
    gestureHandling: 'greedy',
    styles: [
      { featureType: 'poi', elementType: 'labels', stylers: [{ visibility: 'off' }] },
      { featureType: 'transit', elementType: 'labels', stylers: [{ visibility: 'off' }] },
    ],
  })
  carte.addListener('click', () => { personneChoisie.value = null })
  ClasseMarqueur = creerClasseMarqueur(google)
  majCarte()
}

function distanceM(a: any, b: any) {
  const R = 6371000
  const dLat = ((b.lat - a.lat) * Math.PI) / 180
  const dLng = ((b.lng - a.lng) * Math.PI) / 180
  const x = Math.sin(dLat / 2) ** 2 + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x))
}

/** Passager à bord, à moins de 150 m de son conducteur : représenté par le conducteur. */
function dansLeVehicule(p: any) {
  if (p.role !== 'passager' || !p.a_bord || !p.position) return false
  const c = p.trajet.participants.find((x: any) => x.role === 'conducteur')
  return !!c?.position && distanceM(p.position, c.position) < 150
}

function majCarte() {
  if (!carte || !ClasseMarqueur) return
  const vus = new Set<string>()
  for (const p of personnes.value) {
    if (!p.position || dansLeVehicule(p)) continue
    vus.add(p.cle)
    let m = marqueurs.get(p.cle)
    if (!m) {
      m = new ClasseMarqueur(() => { personneChoisie.value = p.id })
      m.setMap(carte)
      marqueurs.set(p.cle, m)
    }
    if (p.role === 'conducteur') p.nbABord = personnes.value.filter((x) => x.trajet.id === p.trajet.id && dansLeVehicule(x)).length
    m.habiller(p, {
      attenue: !!trajetChoisi.value && p.trajet.id !== trajetChoisi.value,
      ancien: age(p.position) > ANCIENNE,
      choisi: p.id === personneChoisie.value,
    })
    m.allerA({ lat: p.position.lat, lng: p.position.lng })
  }
  for (const [cle, m] of marqueurs) {
    if (!vus.has(cle)) { m.setMap(null); marqueurs.delete(cle) }
  }
  if (!premierCadrage && vus.size) {
    premierCadrage = true
    const cible = personne.value
    if (cible?.position) centrerSur(cible)
    else toutVoir(true)
  }
}

function toutVoir(force = false) {
  if (!carte) return
  const points = personnes.value
    .filter((p) => p.position && (!trajetChoisi.value || p.trajet.id === trajetChoisi.value))
    .map((p) => ({ lat: p.position.lat, lng: p.position.lng }))
  if (!points.length) return
  if (points.length === 1) { carte.panTo(points[0]); if (force) carte.setZoom(15); return }
  const limites = new google.maps.LatLngBounds()
  points.forEach((pt) => limites.extend(pt))
  carte.fitBounds(limites, { top: 70, right: 70, bottom: 70, left: 70 })
}

function centrerSur(p: any) {
  if (!carte || !p?.position) return
  carte.panTo({ lat: p.position.lat, lng: p.position.lng })
  if (carte.getZoom() < 15) carte.setZoom(16)
}

function choisirTrajet(id: string | null) {
  trajetChoisi.value = trajetChoisi.value === id ? null : id
  personneChoisie.value = null
  majCarte()
  toutVoir(true)
}

watch(personneChoisie, () => majCarte())

onMounted(() => {
  chargerDonnees()
  initialiserCarte()
  minuterieHorloge = setInterval(() => { maintenant.value = Date.now() }, 1000)
})

onBeforeUnmount(() => {
  actif = false
  if (minuterieDonnees) clearTimeout(minuterieDonnees)
  if (minuterieHorloge) clearInterval(minuterieHorloge)
  for (const m of marqueurs.values()) m.setMap(null)
  marqueurs.clear()
})
</script>

<style>
/* Marqueurs créés hors de Vue (Google Maps) : styles globaux préfixés zm- */
.zm-pm { position: absolute; transform: translate(-50%, -100%); display: flex; flex-direction: column; align-items: center; cursor: pointer; z-index: 1; transition: opacity .3s; }
.zm-pm:hover, .zm-pm.zm-choisi { z-index: 5; }
.zm-pm-halo { position: absolute; top: 2px; width: 46px; height: 46px; border-radius: 50%; background: var(--zm-couleur); opacity: .45; animation: zmHalo 2.4s infinite ease-out; pointer-events: none; }
@keyframes zmHalo { 0% { transform: scale(.85); opacity: .5; } 100% { transform: scale(1.9); opacity: 0; } }
.zm-pm-bulle { position: relative; width: 46px; height: 46px; border-radius: 50%; border: 3px solid var(--zm-couleur); background: var(--zm-couleur); color: #fff; display: flex; align-items: center; justify-content: center; overflow: hidden; font: 800 15px/1 system-ui, sans-serif; box-shadow: 0 0 0 2px #fff, 0 6px 14px rgba(19, 32, 59, .35); }
.zm-pm-bulle img { width: 100%; height: 100%; object-fit: cover; }
.zm-pm-pointe { width: 0; height: 0; border-left: 7px solid transparent; border-right: 7px solid transparent; border-top: 9px solid var(--zm-couleur); margin-top: 1px; }
.zm-pm-nom { margin-top: 3px; max-width: 170px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; background: #fff; color: #13203B; font: 700 11px/1.2 system-ui, sans-serif; padding: 3px 8px; border-radius: 999px; box-shadow: 0 1px 5px rgba(19, 32, 59, .25); }
.zm-pm.zm-conducteur .zm-pm-bulle { width: 52px; height: 52px; }
.zm-pm.zm-choisi .zm-pm-bulle { box-shadow: 0 0 0 3px #fff, 0 0 0 6px var(--zm-couleur), 0 8px 18px rgba(19, 32, 59, .4); }
.zm-pm.zm-ancien .zm-pm-bulle { filter: grayscale(1); opacity: .7; border-color: #9CA3AF; }
.zm-pm.zm-ancien .zm-pm-halo { display: none; }
.zm-pm.zm-attenue { opacity: .35; }
.zm-mini { display: inline-flex; width: 34px; height: 34px; border-radius: 50%; border: 2px solid; padding: 1px; background: #fff; flex-shrink: 0; }
.zm-mini > img, .zm-mini > span { width: 100%; height: 100%; border-radius: 50%; object-fit: cover; display: flex; align-items: center; justify-content: center; color: #fff; font-size: 11px; font-weight: 800; }
.zm-mini-petit { width: 26px; height: 26px; }
.zm-mini-petit > span { font-size: 9px; }
.zm-mini-grand { width: 48px; height: 48px; }
.zm-mini-grand > span { font-size: 15px; }
.zm-bouton-carte { width: 44px; height: 44px; border-radius: 12px; background: #fff; border: 1px solid #E1E7F3; box-shadow: 0 6px 16px -6px rgba(19, 32, 59, .35); display: flex; align-items: center; justify-content: center; color: #25345A; }
.zm-bouton-carte:hover { background: #F4F7FE; }
</style>
