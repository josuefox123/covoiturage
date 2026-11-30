<!--
==========================================================
Fichier :
TableBadge.vue

Description :
Pastille de statut des tableaux (réussi, en attente, refusé…), mêmes
couleurs partout dans le dashboard.

Projet :
Zemy
==========================================================
-->
<template>
  <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold whitespace-nowrap" :class="classes">
    <span class="w-1.5 h-1.5 rounded-full" :class="dot"></span>
    <slot />
  </span>
</template>

<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(defineProps<{ tone?: 'success' | 'warning' | 'danger' | 'info' | 'neutral' | 'primary' }>(), { tone: 'neutral' })

const TONES = {
  success: ['bg-success-light text-success', 'bg-success'],
  warning: ['bg-warning-light text-warning-dark', 'bg-warning'],
  danger: ['bg-error-light text-error', 'bg-error'],
  info: ['bg-primary-light text-primary', 'bg-primary'],
  primary: ['bg-primary text-white', 'bg-white'],
  neutral: ['bg-background text-textLight', 'bg-textMuted'],
} as const

const classes = computed(() => TONES[props.tone][0])
const dot = computed(() => TONES[props.tone][1])
</script>
