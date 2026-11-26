<!--
==========================================================
Fichier :
StatCard.vue

Description :
Chiffre clé du tableau de bord. Sous le chiffre, une information réelle
fournie par l'API (detail) ; une tendance n'est affichée que si elle est
réellement transmise (trend), jamais de valeur par défaut.

Projet :
Zemy
==========================================================
-->
<template>
  <div class="bg-card rounded-xl border border-border p-4 sm:p-5">
    <div v-if="loading" class="animate-pulse space-y-4">
      <div class="flex justify-between items-start">
        <div class="h-4 w-24 bg-border rounded"></div>
        <div class="h-9 w-9 bg-border rounded-lg"></div>
      </div>
      <div class="h-8 w-20 bg-border rounded"></div>
      <div class="h-3 w-32 bg-border rounded"></div>
    </div>

    <div v-else>
      <div class="flex justify-between items-start gap-3">
        <h3 class="text-sm font-medium text-textLight">{{ title }}</h3>
        <div class="p-1.5 sm:p-2 rounded-lg flex-shrink-0" :class="colorClass">
          <Icon :name="icon" class="w-5 h-5" />
        </div>
      </div>

      <div class="mt-1 flex items-baseline gap-2">
        <p class="text-2xl sm:text-3xl font-bold text-text tabular-nums font-display">{{ formattedValue }}</p>
        <span v-if="unit" class="text-sm font-medium text-textMuted">{{ unit }}</span>
      </div>

      <p v-if="trend !== null" class="mt-3 flex items-center gap-1 text-xs font-medium"
        :class="trend > 0 ? 'text-success' : trend < 0 ? 'text-error' : 'text-textMuted'">
        <Icon :name="trend > 0 ? 'ph:trend-up' : trend < 0 ? 'ph:trend-down' : 'ph:minus'" class="w-3.5 h-3.5" />
        {{ Math.abs(trend) }} % sur un mois
      </p>
      <p v-else-if="detail" class="mt-3 text-xs text-textMuted">{{ detail }}</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps({
  title: { type: String, required: true },
  value: { type: [Number, String], required: true },
  icon: { type: String, required: true },
  /** Évolution réelle en %, seulement si l'API la fournit. */
  trend: { type: Number as () => number | null, default: null },
  /** Information complémentaire réelle (ex. « 3 vérifications en attente »). */
  detail: { type: String, default: '' },
  colorClass: { type: String, default: 'bg-primary/10 text-primary' },
  unit: { type: String, default: '' },
  loading: { type: Boolean, default: false }
})

const formattedValue = computed(() => {
  if (typeof props.value === 'number') {
    return new Intl.NumberFormat('fr-FR').format(props.value)
  }
  return props.value
})
</script>
