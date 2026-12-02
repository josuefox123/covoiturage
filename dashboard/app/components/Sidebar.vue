<!--
==========================================================
Fichier :
Sidebar.vue

Description :
Menu latéral du dashboard Zemy. La page active est une pastille bleue
pleine, repérée aussi par un trait bleu sur le bord du menu. En bas,
un raccourci vers l'envoi d'une notification à tous les utilisateurs,
à la fin du menu (il défile avec lui et ne cache jamais un lien).

Projet :
Zemy
==========================================================
-->
<template>
  <aside
    :class="[
      isOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0',
      'fixed lg:static inset-y-0 left-0 z-50 w-64 bg-card h-full flex flex-col transition-transform duration-300 ease-in-out lg:rounded-l-panel'
    ]"
  >
    <div class="h-20 px-6 flex items-center justify-between gap-3">
      <NuxtLink to="/dashboard" class="flex items-center gap-2.5" @click="$emit('close')">
        <img src="/images/logozemy.png" alt="Zemy" class="h-8 object-contain">
        <span class="text-[11px] font-bold text-primary bg-primary-light px-2 py-0.5 rounded-full">Admin</span>
      </NuxtLink>
      <button
        @click="$emit('close')"
        class="lg:hidden p-1.5 text-textLight hover:text-text hover:bg-background rounded-lg transition-colors"
        title="Fermer le menu"
      >
        <Icon name="ph:x" class="w-5 h-5" />
      </button>
    </div>

    <nav class="flex-1 pb-4 overflow-y-auto" aria-label="Navigation principale" @click="$emit('close')">
      <div v-for="group in navigationGroups" :key="group.title" class="mb-4">
        <p class="px-7 mb-1.5 text-xs font-semibold text-textMuted">{{ group.title }}</p>
        <NuxtLink
          v-for="item in group.items"
          :key="item.to"
          :to="item.to"
          :aria-current="isActive(item) ? 'page' : undefined"
          :class="[
            'relative flex items-center gap-3 mx-4 px-3.5 py-2.5 rounded-xl text-sm transition-colors',
            isActive(item)
              ? 'bg-primary text-white font-semibold shadow-active'
              : 'text-textLight font-medium hover:bg-primary-light/70 hover:text-primary'
          ]"
        >
          <span
            v-if="isActive(item)"
            class="absolute -left-4 top-1.5 bottom-1.5 w-1.5 rounded-r-full bg-primary"
            aria-hidden="true"
          ></span>
          <Icon :name="isActive(item) ? `${item.icon}-fill` : item.icon" class="w-5 h-5 flex-shrink-0" />
          <span class="flex-1">{{ item.label }}</span>
          <span
            v-if="item.to === '/support' && nonLusSupport > 0"
            class="min-w-[22px] h-[22px] px-1.5 rounded-full text-[11px] font-bold flex items-center justify-center"
            :class="isActive(item) ? 'bg-white text-primary' : 'bg-error text-white'"
            :aria-label="`${nonLusSupport} message${nonLusSupport > 1 ? 's' : ''} non lu${nonLusSupport > 1 ? 's' : ''}`"
          >{{ nonLusSupport > 99 ? '99+' : nonLusSupport }}</span>
        </NuxtLink>
      </div>

      <!-- Raccourci : annonce à tous les utilisateurs -->
      <div class="px-4 pt-2">
        <div class="relative overflow-hidden rounded-card bg-gradient-to-br from-primary to-[#4F8DFD] p-4 text-white">
          <span class="absolute -right-6 -top-8 w-24 h-24 rounded-full bg-white/10" aria-hidden="true"></span>
          <span class="absolute right-6 -bottom-10 w-20 h-20 rounded-full bg-accent/25" aria-hidden="true"></span>
          <div class="relative w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center mb-3">
            <Icon name="ph:megaphone-fill" class="w-5 h-5 text-accent" />
          </div>
          <p class="relative text-sm font-bold leading-snug">Une annonce pour tout le monde ?</p>
          <p class="relative text-xs text-white/80 mt-1 leading-relaxed">Une notification arrive sur tous les téléphones Zemy.</p>
          <NuxtLink
            to="/notifications"
            class="relative mt-3 flex items-center justify-center gap-2 rounded-xl bg-white text-primary text-sm font-bold py-2 hover:bg-accent hover:text-ink transition-colors"
            @click="$emit('close')"
          >
            Envoyer une notification
          </NuxtLink>
        </div>
      </div>
    </nav>
  </aside>
</template>

<script setup lang="ts">
import { navigationGroups, isNavItemActive, type NavItem } from '~/composables/useNavigation'
import { useAlertesSupport } from '~/composables/useAlertesSupport'

const { nonLus: nonLusSupport } = useAlertesSupport()

defineProps({
  isOpen: {
    type: Boolean,
    default: false
  }
})

defineEmits(['close'])

const route = useRoute()

function isActive(item: NavItem) {
  return isNavItemActive(item, route.path)
}
</script>
