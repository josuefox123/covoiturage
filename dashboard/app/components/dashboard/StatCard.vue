<!--
==========================================================
Fichier :
StatCard.vue

Description :
Chiffre clé du tableau de bord : pastille d'icône colorée, intitulé, chiffre.
Sous le chiffre, une information réelle fournie par l'API (detail) ; une
tendance n'est affichée que si elle est réellement transmise (trend),
jamais de valeur par défaut. Avec `to`, la carte mène à la page concernée.

Projet :
Zemy
==========================================================
-->
<template>
  <component
    :is="to ? NuxtLink : 'div'"
    :to="to || undefined"
    :class="[
      'block bg-card rounded-card shadow-card p-4 sm:p-5 transition',
      to ? 'hover:-translate-y-0.5 hover:ring-2 hover:ring-primary/15 focus-visible:-translate-y-0.5' : ''
    ]"
  >
    <div v-if="loading" class="animate-pulse space-y-4">
      <div class="flex items-center gap-3">
        <div class="h-11 w-11 bg-border rounded-full"></div>
        <div class="h-4 w-24 bg-border rounded"></div>
      </div>
      <div class="h-8 w-20 bg-border rounded"></div>
      <div class="h-3 w-32 bg-border rounded"></div>
    </div>

    <div v-else>
      <div class="flex items-center gap-3">
        <div class="w-11 h-11 rounded-full flex items-center justify-center flex-shrink-0" :class="colorClass">
          <Icon :name="icon" class="w-5 h-5" />
        </div>
        <h3 class="text-sm font-semibold text-textLight leading-tight">{{ title }}</h3>
      </div>

      <div class="mt-4 flex items-baseline gap-1.5 flex-wrap">
        <p class="text-2xl sm:text-[28px] leading-none text-text tabular-nums font-display">{{ formattedValue }}</p>
        <span v-if="unit" class="text-sm font-semibold text-textMuted">{{ unit }}</span>
      </div>

      <p v-if="trend !== null" class="mt-2.5 flex items-center gap-1 text-xs font-semibold"
        :class="trend > 0 ? 'text-success' : trend < 0 ? 'text-error' : 'text-textMuted'">
        <Icon :name="trend > 0 ? 'ph:trend-up' : trend < 0 ? 'ph:trend-down' : 'ph:minus'" class="w-3.5 h-3.5" />
        {{ Math.abs(trend) }} % sur un mois
      </p>
      <p v-else-if="detail" class="mt-2.5 text-xs font-medium text-textMuted">{{ detail }}</p>
    </div>
  </component>
</template>

<script setup lang="ts">
import { computed, resolveComponent } from 'vue'

const NuxtLink = resolveComponent('NuxtLink')

const props = defineProps({
  title: { type: String, required: true },
  value: { type: [Number, String], required: true },
  icon: { type: String, required: true },
  /** Évolution réelle en %, seulement si l'API la fournit. */
  trend: { type: Number as () => number | null, default: null },
  /** Information complémentaire réelle (ex. « 3 vérifications en attente »). */
  detail: { type: String, default: '' },
  /** Couleurs de la pastille d'icône (fond plein + icône contrastée). */
  colorClass: { type: String, default: 'bg-primary text-white' },
  unit: { type: String, default: '' },
  /** Page ouverte au clic (facultatif). */
  to: { type: String, default: '' },
  loading: { type: Boolean, default: false }
})

const formattedValue = computed(() => {
  if (typeof props.value === 'number') {
    return new Intl.NumberFormat('fr-FR').format(props.value)
  }
  return props.value
})
</script>
