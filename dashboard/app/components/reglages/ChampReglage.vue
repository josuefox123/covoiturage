<!--
==========================================================
Fichier :
ChampReglage.vue

Description :
Champ numérique d'un réglage financier : libellé, unité, valeurs rapides,
phrase d'aide et message d'erreur sous le champ. Une saisie vide renvoie null
(ex. « maximum » sans limite).

Projet :
Zemy
==========================================================
-->
<template>
  <div class="rounded-xl border p-4 space-y-3 transition-colors" :class="erreur ? 'border-red-300 bg-red-50/40' : 'border-border bg-background/60'">
    <label :for="id" class="block text-sm font-semibold text-text">{{ libelle }}</label>
    <div class="relative">
      <input
        :id="id"
        type="number"
        inputmode="decimal"
        :step="pas"
        min="0"
        :value="modelValue ?? ''"
        :disabled="desactive"
        :placeholder="videPossible ? 'Aucune limite' : ''"
        :aria-invalid="!!erreur"
        :aria-describedby="`${id}-aide`"
        class="w-full bg-white border rounded-lg pl-3 py-2.5 text-lg font-bold text-text tabular-nums focus:outline-none focus:ring-2 disabled:bg-gray-50 disabled:text-textMuted"
        :class="[erreur ? 'border-red-400 focus:ring-red-200' : 'border-border focus:ring-primary/20 focus:border-primary', unite.length > 5 ? 'pr-24' : 'pr-16']"
        @input="saisir(($event.target as HTMLInputElement).value)"
      >
      <span class="absolute right-3 top-3 text-xs font-semibold text-textMuted pointer-events-none">{{ unite }}</span>
    </div>
    <div v-if="raccourcis?.length" class="flex flex-wrap gap-1.5">
      <button
        v-for="v in raccourcis" :key="v" type="button" :disabled="desactive"
        class="px-2.5 py-1 text-xs font-semibold rounded-md border transition-colors disabled:opacity-50"
        :class="modelValue === v ? 'bg-primary text-white border-primary' : 'bg-white text-textMuted border-border hover:border-primary/40 hover:text-text'"
        @click="emit('update:modelValue', v)"
      >
        {{ v.toLocaleString('fr-FR') }}{{ unite.startsWith('%') ? ' %' : '' }}
      </button>
      <button
        v-if="videPossible" type="button" :disabled="desactive"
        class="px-2.5 py-1 text-xs font-semibold rounded-md border transition-colors disabled:opacity-50"
        :class="modelValue === null ? 'bg-primary text-white border-primary' : 'bg-white text-textMuted border-border hover:border-primary/40 hover:text-text'"
        @click="emit('update:modelValue', null)"
      >
        Sans limite
      </button>
    </div>
    <p v-if="erreur" :id="`${id}-aide`" class="text-xs font-semibold text-red-700 flex items-start gap-1">
      <Icon name="ph:warning-circle" class="w-3.5 h-3.5 shrink-0 mt-px" /> {{ erreur }}
    </p>
    <p v-else :id="`${id}-aide`" class="text-xs text-textMuted">{{ aide }}</p>
  </div>
</template>

<script setup lang="ts">
import { useId } from 'vue'

const props = defineProps<{
  modelValue: number | null
  libelle: string
  unite: string
  pas?: number
  raccourcis?: number[]
  aide?: string
  erreur?: string
  desactive?: boolean
  videPossible?: boolean
}>()
const emit = defineEmits<{ 'update:modelValue': [number | null] }>()
const id = `reglage-${useId()}`

function saisir(texte: string) {
  if (texte.trim() === '') {
    emit('update:modelValue', null)
    return
  }
  const n = Number(texte.replace(',', '.'))
  emit('update:modelValue', Number.isFinite(n) ? n : props.modelValue)
}
</script>
