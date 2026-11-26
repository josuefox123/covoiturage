<!--
==========================================================
Fichier :
RecentActivity.vue

Description :
Dernières réservations et derniers trajets publiés (fournis par l'API),
du plus récent au plus ancien, avec l'heure relative (« il y a 5 min »).

Projet :
Zemy
==========================================================
-->
<template>
  <div class="bg-card rounded-card shadow-card p-5 sm:p-6">
    <div class="flex justify-between items-center mb-4">
      <h3 class="text-lg font-bold text-text">Activité récente</h3>
      <NuxtLink to="/bookings" class="text-sm font-semibold text-primary hover:text-primary-dark transition-colors">
        Voir les réservations
      </NuxtLink>
    </div>

    <div v-if="loading" class="space-y-4">
      <div v-for="i in 5" :key="i" class="flex items-center gap-3 animate-pulse">
        <div class="w-11 h-11 rounded-xl bg-border flex-shrink-0"></div>
        <div class="flex-1 space-y-2">
          <div class="h-3.5 bg-border rounded w-2/3"></div>
          <div class="h-3 bg-border rounded w-1/3"></div>
        </div>
      </div>
    </div>

    <div v-else-if="!sorted.length" class="py-8 text-center">
      <Icon name="ph:clock" class="w-8 h-8 text-textMuted mx-auto mb-2" />
      <p class="text-sm text-textMuted">Les nouvelles réservations et les trajets publiés apparaîtront ici.</p>
    </div>

    <ul v-else class="divide-y divide-border/70">
      <li v-for="(activity, idx) in sorted" :key="activity.id || idx" class="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
        <div class="w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0" :class="styleFor(activity).box">
          <Icon :name="styleFor(activity).icon" class="w-5 h-5" />
        </div>
        <div class="flex-1 min-w-0">
          <p class="text-sm font-semibold text-text truncate">{{ activity.type }}</p>
          <p class="text-xs text-textMuted truncate">{{ activity.user || '—' }}</p>
        </div>
        <span class="text-xs font-semibold text-textLight whitespace-nowrap">{{ formatTime(activity.time) }}</span>
      </li>
    </ul>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps({
  activities: { type: Array as () => any[], required: true },
  /** Nombre maximum de lignes affichées. */
  limit: { type: Number, default: 6 },
  loading: { type: Boolean, default: false }
})

const sorted = computed(() =>
  [...(props.activities || [])]
    .sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime())
    .slice(0, props.limit)
)

/** Réservation (identifiant « b_… ») en bleu, trajet (« r_… ») en jaune. */
function styleFor(activity: any) {
  const id = String(activity.id || '')
  if (id.startsWith('r_')) return { box: 'bg-accent-light text-accent-dark', icon: 'ph:car-fill' }
  return { box: 'bg-primary-light text-primary', icon: 'ph:ticket-fill' }
}

const formatTime = (timeStr: string) => {
  if (!timeStr) return ''
  const date = new Date(timeStr)
  const diffMins = Math.floor((Date.now() - date.getTime()) / 60000)

  if (diffMins < 1) return "À l'instant"
  if (diffMins < 60) return `Il y a ${diffMins} min`
  if (diffMins < 1440) return `Il y a ${Math.floor(diffMins / 60)} h`
  return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' }).format(date)
}
</script>
