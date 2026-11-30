<!--
==========================================================
Fichier :
TablePeriod.vue

Description :
Filtre de période (date ET heure) : raccourcis (aujourd'hui, 7 jours,
ce mois-ci…) ou dates libres « du … au … ». v-model:from et v-model:to
au format « AAAA-MM-JJTHH:mm » (heure locale), vides = sans limite.

Projet :
Zemy
==========================================================
-->
<template>
  <div ref="root" class="relative">
    <button
      type="button"
      class="h-10 inline-flex items-center gap-2 px-3.5 rounded-xl border text-sm font-semibold transition-colors whitespace-nowrap"
      :class="active ? 'border-primary/40 bg-primary-light text-primary' : 'border-border bg-card text-textLight hover:text-text'"
      :aria-expanded="open"
      @click="open = !open"
    >
      <Icon name="ph:calendar-blank" class="w-4 h-4" />
      <span>{{ summary }}</span>
      <Icon name="ph:caret-down" class="w-3.5 h-3.5" />
    </button>

    <div
      v-if="open"
      class="absolute right-0 mt-2 w-[min(92vw,360px)] bg-card rounded-2xl shadow-frame border border-border p-4 z-30"
      role="dialog"
      :aria-label="`Filtrer par ${label.toLowerCase()}`"
    >
      <p class="text-xs font-semibold text-textMuted mb-2">{{ label }}</p>
      <div class="grid grid-cols-2 gap-2 mb-4">
        <button
          v-for="p in presets"
          :key="p.label"
          type="button"
          class="text-sm font-semibold rounded-lg px-3 py-2 text-left transition-colors"
          :class="isPreset(p) ? 'bg-primary text-white' : 'bg-background text-text hover:bg-primary-light hover:text-primary'"
          @click="applyPreset(p)"
        >{{ p.label }}</button>
      </div>

      <div class="space-y-2">
        <label class="block">
          <span class="text-xs font-semibold text-textMuted">Du</span>
          <input v-model="draftFrom" type="datetime-local" class="mt-1 w-full h-10 px-3 rounded-lg border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary">
        </label>
        <label class="block">
          <span class="text-xs font-semibold text-textMuted">Au</span>
          <input v-model="draftTo" type="datetime-local" class="mt-1 w-full h-10 px-3 rounded-lg border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary">
        </label>
      </div>

      <div class="flex items-center justify-between mt-4">
        <button type="button" class="text-sm font-semibold text-textLight hover:text-error" @click="clear">Toutes les dates</button>
        <button type="button" class="h-9 px-4 rounded-lg bg-primary text-white text-sm font-bold hover:bg-primary-dark" @click="apply">Appliquer</button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'

const props = withDefaults(defineProps<{ from: string; to: string; label?: string }>(), { label: 'Période' })
const emit = defineEmits<{ 'update:from': [v: string]; 'update:to': [v: string] }>()

const open = ref(false)
const root = ref<HTMLElement | null>(null)
const draftFrom = ref(props.from)
const draftTo = ref(props.to)
watch(() => [props.from, props.to], ([f, t]) => { draftFrom.value = f; draftTo.value = t })

const pad = (n: number) => String(n).padStart(2, '0')
const local = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
const debutJour = (d: Date) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x }
const finJour = (d: Date) => { const x = new Date(d); x.setHours(23, 59, 0, 0); return x }

interface Preset { label: string; range: () => [Date, Date] }
const presets: Preset[] = [
  { label: "Aujourd'hui", range: () => [debutJour(new Date()), finJour(new Date())] },
  { label: 'Hier', range: () => { const d = new Date(); d.setDate(d.getDate() - 1); return [debutJour(d), finJour(d)] } },
  { label: '7 derniers jours', range: () => { const d = new Date(); d.setDate(d.getDate() - 6); return [debutJour(d), finJour(new Date())] } },
  { label: '30 derniers jours', range: () => { const d = new Date(); d.setDate(d.getDate() - 29); return [debutJour(d), finJour(new Date())] } },
  { label: 'Ce mois-ci', range: () => { const d = new Date(); return [new Date(d.getFullYear(), d.getMonth(), 1), finJour(new Date(d.getFullYear(), d.getMonth() + 1, 0))] } },
  { label: 'Mois dernier', range: () => { const d = new Date(); return [new Date(d.getFullYear(), d.getMonth() - 1, 1), finJour(new Date(d.getFullYear(), d.getMonth(), 0))] } },
]

const isPreset = (p: Preset) => { const [a, b] = p.range(); return props.from === local(a) && props.to === local(b) }
const active = computed(() => !!(props.from || props.to))

const court = (v: string) => {
  const d = new Date(v)
  const heure = d.getHours() || d.getMinutes() ? ` ${pad(d.getHours())}:${pad(d.getMinutes())}` : ''
  return `${d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })}${heure}`
}
const summary = computed(() => {
  const preset = presets.find(isPreset)
  if (preset) return preset.label
  if (props.from && props.to) return `${court(props.from)} → ${court(props.to)}`
  if (props.from) return `Depuis le ${court(props.from)}`
  if (props.to) return `Jusqu'au ${court(props.to)}`
  return props.label
})

function applyPreset(p: Preset) {
  const [a, b] = p.range()
  emit('update:from', local(a))
  emit('update:to', local(b))
  open.value = false
}
function apply() {
  let f = draftFrom.value
  let t = draftTo.value
  if (f && t && f > t) [f, t] = [t, f]
  emit('update:from', f)
  emit('update:to', t)
  open.value = false
}
function clear() {
  emit('update:from', '')
  emit('update:to', '')
  open.value = false
}

function onDocClick(e: MouseEvent) {
  if (open.value && root.value && !root.value.contains(e.target as Node)) open.value = false
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') open.value = false
}
onMounted(() => { document.addEventListener('mousedown', onDocClick); document.addEventListener('keydown', onKey) })
onBeforeUnmount(() => { document.removeEventListener('mousedown', onDocClick); document.removeEventListener('keydown', onKey) })
</script>
