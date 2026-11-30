<!--
==========================================================
Fichier :
TableBulkModal.vue

Description :
Confirmation puis exécution d'une action groupée (supprimer, archiver,
restaurer…). Avant : nombre d'éléments, aperçu, éléments ignorés et
pourquoi, motif éventuel, et saisie d'un mot de confirmation pour les
actions définitives. Pendant : barre de progression (4 envois à la fois).
Après : bilan, avec la raison de chaque refus renvoyée par le serveur.

Projet :
Zemy
==========================================================
-->
<template>
  <Teleport to="body">
    <Transition name="modal">
      <div v-if="show" class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/60 backdrop-blur-sm" @click.self="close">
        <div class="bg-card w-full max-w-lg rounded-panel shadow-frame overflow-hidden" role="dialog" aria-modal="true" :aria-labelledby="titleId">
          <div class="p-6">
            <div class="flex items-start gap-4">
              <div class="w-12 h-12 rounded-2xl flex items-center justify-center flex-shrink-0" :class="toneBox">
                <Icon :name="stage === 'done' ? doneIcon : icon" class="w-6 h-6" />
              </div>
              <div class="min-w-0">
                <h2 :id="titleId" class="text-lg font-bold text-text leading-tight">{{ stage === 'done' ? doneTitle : title }}</h2>
                <p v-if="stage === 'confirm'" class="text-sm text-textLight mt-1">{{ description }}</p>
              </div>
            </div>

            <!-- Confirmation -->
            <template v-if="stage === 'confirm'">
              <div class="mt-5 rounded-xl bg-background p-3 max-h-40 overflow-y-auto">
                <p class="text-xs font-semibold text-textMuted mb-1.5">
                  {{ eligible.length }} élément{{ eligible.length > 1 ? 's' : '' }} concerné{{ eligible.length > 1 ? 's' : '' }}
                </p>
                <ul class="text-sm text-text space-y-0.5">
                  <li v-for="(row, i) in eligible.slice(0, 8)" :key="i" class="truncate">• {{ itemLabel(row) }}</li>
                  <li v-if="eligible.length > 8" class="text-textMuted">… et {{ eligible.length - 8 }} autre{{ eligible.length - 8 > 1 ? 's' : '' }}</li>
                </ul>
              </div>

              <div v-if="skipped.length" class="mt-3 rounded-xl bg-warning-light p-3">
                <p class="text-xs font-semibold text-warning-dark mb-1">
                  {{ skipped.length }} ignoré{{ skipped.length > 1 ? 's' : '' }}
                </p>
                <ul class="text-xs text-warning-dark space-y-0.5 max-h-24 overflow-y-auto">
                  <li v-for="(s, i) in skipped.slice(0, 6)" :key="i" class="truncate">{{ itemLabel(s.row) }} : {{ s.reason }}</li>
                  <li v-if="skipped.length > 6">… et {{ skipped.length - 6 }} autre{{ skipped.length - 6 > 1 ? 's' : '' }}</li>
                </ul>
              </div>

              <label v-if="reasonLabel" class="block mt-4">
                <span class="text-sm font-semibold text-text">{{ reasonLabel }}</span>
                <textarea
                  v-model="reason"
                  rows="2"
                  class="mt-1 w-full px-3 py-2 rounded-xl border border-border text-sm focus:outline-none focus:ring-4 focus:ring-primary/10 focus:border-primary/50"
                  :placeholder="reasonPlaceholder"
                ></textarea>
              </label>

              <label v-if="requireText" class="block mt-4">
                <span class="text-sm text-text">Pour confirmer, tapez <strong class="font-bold">{{ requireText }}</strong></span>
                <input
                  v-model="typed"
                  type="text"
                  autocomplete="off"
                  class="mt-1 w-full h-10 px-3 rounded-xl border border-border text-sm focus:outline-none focus:ring-4 focus:ring-error/10 focus:border-error/50"
                >
              </label>
            </template>

            <!-- Progression -->
            <div v-else-if="stage === 'running'" class="mt-6">
              <div class="flex justify-between text-sm mb-2">
                <span class="text-textLight">Traitement en cours…</span>
                <span class="font-semibold text-text tabular-nums">{{ done }} / {{ eligible.length }}</span>
              </div>
              <div class="h-2.5 rounded-full bg-background overflow-hidden">
                <div class="h-full rounded-full bg-primary transition-all duration-200" :style="{ width: `${progress}%` }"></div>
              </div>
              <p class="text-xs text-textMuted mt-2">Gardez cette fenêtre ouverte jusqu'à la fin.</p>
            </div>

            <!-- Bilan -->
            <div v-else class="mt-5 space-y-3">
              <p class="text-sm text-text">{{ summary }}</p>
              <div v-if="failed.length" class="rounded-xl bg-error-light p-3 max-h-48 overflow-y-auto">
                <ul class="text-xs text-error space-y-1">
                  <li v-for="(f, i) in failed" :key="i"><span class="font-semibold">{{ itemLabel(f.row) }}</span> : {{ f.message }}</li>
                </ul>
              </div>
            </div>
          </div>

          <div class="px-6 py-4 bg-background/60 border-t border-border flex justify-end gap-3">
            <template v-if="stage === 'confirm'">
              <button type="button" class="h-10 px-4 rounded-xl text-sm font-semibold text-textLight hover:bg-border/60" @click="close">Annuler</button>
              <button
                type="button"
                class="h-10 px-5 rounded-xl text-sm font-bold text-white disabled:opacity-50 disabled:cursor-not-allowed"
                :class="toneButton"
                :disabled="!canConfirm"
                @click="run"
              >{{ confirmLabel }} ({{ eligible.length }})</button>
            </template>
            <button v-else-if="stage === 'done'" type="button" class="h-10 px-5 rounded-xl text-sm font-bold text-white bg-primary hover:bg-primary-dark" @click="close">Fermer</button>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'

const props = withDefaults(defineProps<{
  show: boolean
  title: string
  description?: string
  confirmLabel: string
  tone?: 'danger' | 'warning' | 'primary'
  icon?: string
  rows: any[]
  itemLabel: (row: any) => string
  /** Raison d'ignorer une ligne (déjà archivée, trajet réservé…) ; null = traitée. */
  skip?: (row: any) => string | null
  /** Action sur une ligne ; une erreur la compte comme refusée. */
  action: (row: any, reason: string) => Promise<unknown>
  /** Mot à taper pour confirmer (actions définitives). */
  requireText?: string
  reasonLabel?: string
  reasonPlaceholder?: string
  reasonRequired?: boolean
}>(), {
  description: '',
  tone: 'primary',
  icon: 'ph:stack',
  requireText: '',
  reasonLabel: '',
  reasonPlaceholder: '',
  reasonRequired: false,
})

const emit = defineEmits<{
  close: []
  done: [result: { succeeded: any[]; failed: { row: any; message: string }[] }]
}>()

const titleId = `bulk-${Math.random().toString(36).slice(2, 8)}`
const stage = ref<'confirm' | 'running' | 'done'>('confirm')
const reason = ref('')
const typed = ref('')
const done = ref(0)
const succeeded = ref<any[]>([])
const failed = ref<{ row: any; message: string }[]>([])

watch(() => props.show, (v) => {
  if (v) {
    stage.value = 'confirm'
    reason.value = ''
    typed.value = ''
    done.value = 0
    succeeded.value = []
    failed.value = []
  }
})

const skipped = computed(() =>
  props.skip ? props.rows.map((row) => ({ row, reason: props.skip!(row) })).filter((s) => s.reason) as { row: any; reason: string }[] : []
)
const eligible = computed(() => {
  const ignores = new Set(skipped.value.map((s) => s.row))
  return props.rows.filter((r) => !ignores.has(r))
})
const progress = computed(() => (eligible.value.length ? Math.round((done.value / eligible.value.length) * 100) : 0))

const canConfirm = computed(() =>
  eligible.value.length > 0
  && (!props.requireText || typed.value.trim().toUpperCase() === props.requireText.toUpperCase())
  && (!props.reasonRequired || reason.value.trim().length > 0)
)

const toneBox = computed(() => {
  if (stage.value === 'done') return failed.value.length ? 'bg-warning-light text-warning-dark' : 'bg-success-light text-success'
  return props.tone === 'danger' ? 'bg-error-light text-error' : props.tone === 'warning' ? 'bg-warning-light text-warning-dark' : 'bg-primary-light text-primary'
})
const toneButton = computed(() =>
  props.tone === 'danger' ? 'bg-error hover:bg-error/90' : props.tone === 'warning' ? 'bg-warning-dark hover:bg-warning-dark/90' : 'bg-primary hover:bg-primary-dark'
)
const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`
const summary = computed(() => [
  pluriel(succeeded.value.length, 'réussi'),
  failed.value.length ? pluriel(failed.value.length, 'refusé') : '',
  skipped.value.length ? pluriel(skipped.value.length, 'ignoré') : '',
].filter(Boolean).join(', ') + '.')
const doneIcon = computed(() => (failed.value.length ? 'ph:warning-circle-fill' : 'ph:check-circle-fill'))
const doneTitle = computed(() => (failed.value.length ? 'Terminé, avec des refus' : 'Terminé'))

/** Message lisible d'une erreur de l'API. */
function messageErreur(e: any): string {
  const data = e?.data
  if (typeof data === 'string' && data.length < 200) return data
  if (data?.error) return String(data.error)
  if (data?.detail) return String(data.detail)
  if (data && typeof data === 'object') {
    const premier = Object.values(data)[0]
    if (premier) return Array.isArray(premier) ? String(premier[0]) : String(premier)
  }
  return e?.statusCode === 404 ? 'Élément introuvable (déjà supprimé ?)' : 'Erreur du serveur'
}

async function run() {
  if (!canConfirm.value) return
  stage.value = 'running'
  const file = [...eligible.value]
  const motif = reason.value.trim()
  const travailleur = async () => {
    while (file.length) {
      const row = file.shift()
      try {
        await props.action(row, motif)
        succeeded.value.push(row)
      } catch (e) {
        failed.value.push({ row, message: messageErreur(e) })
      } finally {
        done.value++
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, file.length) }, travailleur))
  stage.value = 'done'
  emit('done', { succeeded: succeeded.value, failed: failed.value })
}

function close() {
  if (stage.value === 'running') return
  emit('close')
}
</script>

<style scoped>
.modal-enter-active,
.modal-leave-active {
  transition: opacity 0.18s ease;
}
.modal-enter-from,
.modal-leave-to {
  opacity: 0;
}
</style>
