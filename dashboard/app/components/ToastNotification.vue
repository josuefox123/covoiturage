<!--
==========================================================
Fichier :
ToastNotification.vue

Description :
Message bref en haut à droite (succès, erreur, avertissement, info), fermé
automatiquement après quelques secondes. Un nouveau message affiché pendant
qu'un autre est visible relance le délai (sinon il disparaissait aussitôt).

Projet :
Zemy
==========================================================
-->
<template>
  <Transition name="toast">
    <div
      v-if="isVisible"
      role="status"
      aria-live="polite"
      class="fixed top-5 right-5 z-[100] flex items-center space-x-3 px-4 py-3.5 rounded-xl shadow-lg border max-w-sm w-full"
      :class="typeConfig.bg"
    >
      <Icon :name="typeConfig.icon" class="w-5 h-5 flex-shrink-0" :class="typeConfig.iconColor" />
      <div class="flex-1">
        <p class="text-sm font-semibold" :class="typeConfig.textColor">{{ title }}</p>
        <p v-if="message" class="text-xs mt-0.5 opacity-80" :class="typeConfig.textColor">{{ message }}</p>
      </div>
      <button @click="$emit('close')" class="flex-shrink-0 opacity-70 hover:opacity-100 transition-opacity">
        <Icon name="ph:x" class="w-4 h-4" :class="typeConfig.textColor" />
      </button>
    </div>
  </Transition>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, watch } from 'vue'
const props = defineProps<{
  show?: boolean
  modelValue?: boolean
  type?: 'success' | 'error' | 'warning' | 'info'
  title: string
  message?: string
  duration?: number
}>()

const emit = defineEmits<{
  close: []
  'update:modelValue': [value: boolean]
}>()

const isVisible = computed(() => props.show !== undefined ? props.show : props.modelValue)

const typeConfig = computed(() => {
  const map: Record<string, any> = {
    success: {
      bg: 'bg-green-50 border-green-200',
      icon: 'ph:check-circle-fill',
      iconColor: 'text-success',
      textColor: 'text-green-800',
    },
    error: {
      bg: 'bg-red-50 border-red-200',
      icon: 'ph:x-circle-fill',
      iconColor: 'text-error',
      textColor: 'text-red-800',
    },
    warning: {
      bg: 'bg-amber-50 border-amber-200',
      icon: 'ph:warning-fill',
      iconColor: 'text-warning',
      textColor: 'text-amber-800',
    },
    info: {
      bg: 'bg-blue-50 border-blue-200',
      icon: 'ph:info-fill',
      iconColor: 'text-primary',
      textColor: 'text-blue-800',
    },
  }
  return map[props.type || 'info']
})
let minuterie: ReturnType<typeof setTimeout> | null = null
const DUREE_MIN = 3500

/** (Re)lance la fermeture automatique : à l'ouverture et à chaque nouveau message. */
watch(
  () => [isVisible.value, props.title, props.message, props.type],
  () => {
    if (minuterie) clearTimeout(minuterie)
    minuterie = null
    if (!isVisible.value) return
    // Les messages longs (erreurs détaillées) restent un peu plus longtemps à l'écran
    const duree = props.duration || Math.max(DUREE_MIN, 2000 + (props.message || '').length * 45)
    minuterie = setTimeout(() => {
      emit('close')
      emit('update:modelValue', false)
    }, duree)
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  if (minuterie) clearTimeout(minuterie)
})
</script>

<style scoped>
.toast-enter-active {
  transition: all 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275);
}
.toast-leave-active {
  transition: all 0.2s ease-in;
}
.toast-enter-from {
  opacity: 0;
  transform: translateX(100%);
}
.toast-leave-to {
  opacity: 0;
  transform: translateX(100%);
}
</style>
