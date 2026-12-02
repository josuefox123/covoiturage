<!--
==========================================================
Fichier :
PositionUtilisateur.vue

Description :
Fiche utilisateur : position actuelle (aperçu de carte, trajet, fraîcheur,
vitesse), avec « Suivre en direct » et « Google Maps ». Rafraîchie toutes les
10 secondes tant que la fiche est ouverte. Sans trajet en cours : aucune
position, et on explique pourquoi.

Projet :
Zemy
==========================================================
-->
<template>
  <section>
    <h3 class="text-xs font-semibold text-textMuted mb-2">Position actuelle</h3>

    <div v-if="chargement" class="h-40 rounded-2xl bg-background animate-pulse"></div>

    <div v-else-if="donnees?.position" class="rounded-2xl border border-border overflow-hidden">
      <div class="relative h-40 bg-gray-100">
        <img
          v-if="image && !imageKo"
          :src="image"
          alt="Position sur la carte"
          class="w-full h-full object-cover"
          @error="imageKo = true"
        >
        <div v-else class="w-full h-full flex items-center justify-center text-sm text-textMuted">
          {{ donnees.position.lat.toFixed(5) }}, {{ donnees.position.lng.toFixed(5) }}
        </div>
        <span class="absolute top-2 left-2 inline-flex items-center gap-1.5 bg-white/95 rounded-full px-2.5 py-1 text-[11px] font-bold text-secondary-dark shadow">
          <span class="w-2 h-2 rounded-full bg-emerald-500"></span>
          {{ fraicheur }}
        </span>
      </div>
      <div class="p-3 space-y-1">
        <p class="text-sm font-semibold text-text">
          {{ donnees.role === 'conducteur' ? 'Conduit' : 'Passager du trajet' }}
          {{ ville(donnees.trajet.depart) }} → {{ ville(donnees.trajet.arrivee) }}
        </p>
        <p class="text-xs text-textMuted">
          Départ {{ donnees.trajet.heure }}
          <template v-if="donnees.position.vitesse != null"> · {{ Math.round(donnees.position.vitesse) }} km/h</template>
          <template v-if="donnees.position.precision != null"> · précision ± {{ Math.round(donnees.position.precision) }} m</template>
        </p>
        <div class="flex gap-2 pt-2">
          <NuxtLink :to="`/suivi?user=${userId}`" class="btn-primary flex-1 justify-center">
            <Icon name="ph:broadcast-bold" class="w-4 h-4" /> Suivre en direct
          </NuxtLink>
          <a
            class="btn-secondary flex-1 justify-center"
            :href="`https://www.google.com/maps/search/?api=1&query=${donnees.position.lat},${donnees.position.lng}`"
            target="_blank"
            rel="noopener"
          >
            <Icon name="ph:map-trifold" class="w-4 h-4" /> Google Maps
          </a>
        </div>
      </div>
    </div>

    <div v-else class="rounded-2xl border border-dashed border-border p-4 flex gap-3 items-start">
      <Icon name="ph:map-pin-simple-slash" class="w-5 h-5 text-textMuted shrink-0 mt-0.5" />
      <p class="text-sm text-textLight">
        {{ erreur || donnees?.message || "Aucune position en ce moment : elle n'est partagée que pendant un trajet en cours." }}
      </p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'

const props = defineProps<{ userId: string }>()

const { fetchApi } = useApi()
const { carteStatique } = useGoogleMaps()

const donnees = ref<any>(null)
const chargement = ref(true)
const erreur = ref('')
const imageKo = ref(false)
let minuterie: ReturnType<typeof setInterval> | null = null

const ville = (lieu: string) => nomLieu(lieu).split(',')[0].trim()
const image = computed(() => (donnees.value?.position ? carteStatique(donnees.value.position.lat, donnees.value.position.lng) : ''))
const fraicheur = computed(() => {
  const s = donnees.value?.position?.age_secondes ?? 0
  if (s < 15) return "À l'instant"
  if (s < 60) return `Il y a ${s} s`
  return `Il y a ${Math.round(s / 60)} min`
})

async function charger(silencieux = false) {
  if (!props.userId) return
  if (!silencieux) chargement.value = true
  try {
    donnees.value = await fetchApi(`/admin/users/${props.userId}/position/`)
    erreur.value = ''
  } catch {
    if (!silencieux) erreur.value = 'Impossible de récupérer la position pour le moment.'
  } finally {
    chargement.value = false
  }
}

watch(
  () => props.userId,
  (id) => {
    donnees.value = null
    imageKo.value = false
    if (minuterie) clearInterval(minuterie)
    if (!id) return
    charger()
    minuterie = setInterval(() => charger(true), 10000)
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  if (minuterie) clearInterval(minuterie)
})
</script>
