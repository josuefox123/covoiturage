<!--
==========================================================
Fichier :
AlertesSupport.vue

Description :
Fenêtres d'alerte « nouveau message au support », en bas à droite, sur
toutes les pages du dashboard : nom du client, aperçu du message,
« Répondre » (ouvre la conversation) et fermeture. Elles disparaissent
seules après 20 secondes (pas pendant le survol).

Projet :
Zemy
==========================================================
-->
<template>
  <div class="fixed z-[90] bottom-4 right-4 left-4 sm:left-auto sm:w-[380px] flex flex-col gap-3 pointer-events-none" aria-live="polite">
    <TransitionGroup name="alerte">
      <article
        v-for="a in alertes"
        :key="a.id"
        class="pointer-events-auto bg-card rounded-2xl shadow-frame border border-border overflow-hidden"
        role="alert"
        @mouseenter="enPause = a.id"
        @mouseleave="enPause = null"
      >
        <div class="flex items-start gap-3 p-4">
          <div class="relative shrink-0">
            <img v-if="a.avatar" :src="getMediaUrl(a.avatar)" alt="" class="w-11 h-11 rounded-full object-cover">
            <span v-else class="w-11 h-11 rounded-full bg-primary text-white font-bold flex items-center justify-center">{{ a.nom.charAt(0).toUpperCase() }}</span>
            <span class="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-secondary border-2 border-card flex items-center justify-center">
              <Icon name="ph:chat-circle-dots-fill" class="w-3 h-3 text-white" />
            </span>
          </div>
          <div class="min-w-0 flex-1">
            <p class="text-xs font-semibold text-secondary">Nouveau message au support</p>
            <p class="text-sm font-bold text-text truncate">{{ a.nom }}</p>
            <p class="text-sm text-textLight line-clamp-2 mt-0.5">{{ a.apercu }}</p>
          </div>
          <button class="w-7 h-7 rounded-lg text-textMuted hover:text-text hover:bg-background flex items-center justify-center shrink-0" title="Fermer" @click="fermerAlerte(a.id)">
            <Icon name="ph:x" class="w-4 h-4" />
          </button>
        </div>
        <div class="flex border-t border-border">
          <button class="flex-1 py-2.5 text-sm font-semibold text-textLight hover:bg-background" @click="fermerAlerte(a.id)">Plus tard</button>
          <button class="flex-1 py-2.5 text-sm font-bold text-white bg-primary hover:bg-primary-dark flex items-center justify-center gap-1.5" @click="repondre(a)">
            <Icon name="ph:arrow-bend-up-left-bold" class="w-4 h-4" /> Répondre
          </button>
        </div>
        <div v-if="enPause !== a.id" class="h-1 bg-primary/15">
          <div class="h-full bg-primary origin-left alerte-duree"></div>
        </div>
      </article>
    </TransitionGroup>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue'
import { useAlertesSupport, type AlerteSupport } from '~/composables/useAlertesSupport'

const { alertes, fermerAlerte } = useAlertesSupport()
const enPause = ref<string | null>(null)
const DUREE = 20000
const minuteries = new Map<string, ReturnType<typeof setTimeout>>()

function programmer(a: AlerteSupport) {
  if (minuteries.has(a.id)) return
  minuteries.set(a.id, setTimeout(function fermerSiPossible() {
    if (enPause.value === a.id) {
      minuteries.set(a.id, setTimeout(fermerSiPossible, 3000))
      return
    }
    minuteries.delete(a.id)
    fermerAlerte(a.id)
  }, DUREE))
}

watch(alertes, (liste) => {
  liste.forEach(programmer)
  for (const [id, t] of minuteries) {
    if (!liste.some((a) => a.id === id)) { clearTimeout(t); minuteries.delete(id) }
  }
}, { immediate: true, deep: true })

function repondre(a: AlerteSupport) {
  fermerAlerte(a.id)
  navigateTo({ path: '/support', query: { conv: a.conversationId } })
}

onBeforeUnmount(() => minuteries.forEach((t) => clearTimeout(t)))
</script>

<style scoped>
.alerte-enter-active, .alerte-leave-active { transition: all 0.25s ease; }
.alerte-enter-from { opacity: 0; transform: translateY(12px) scale(0.98); }
.alerte-leave-to { opacity: 0; transform: translateX(24px); }
.alerte-duree { animation: alerteDuree 20s linear forwards; }
@keyframes alerteDuree { from { transform: scaleX(1); } to { transform: scaleX(0); } }
@media (prefers-reduced-motion: reduce) {
  .alerte-duree { animation: none; }
  .alerte-enter-active, .alerte-leave-active { transition: none; }
}
</style>
