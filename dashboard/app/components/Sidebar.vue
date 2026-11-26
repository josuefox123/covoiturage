<!--
==========================================================
Fichier :
Sidebar.vue

Description :
Menu latéral du dashboard Zemy. La page active est signalée par un
repère jaune (marquage au sol) sur la gauche de l'élément.

Projet :
Zemy
==========================================================
-->
<template>
  <aside
    :class="[
      isOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0',
      'fixed lg:static inset-y-0 left-0 z-50 w-64 bg-card border-r border-border h-full flex flex-col transition-transform duration-300 ease-in-out'
    ]"
  >
    <div class="h-16 px-6 flex items-center justify-between gap-3 border-b border-border">
      <NuxtLink to="/dashboard" class="flex items-center gap-2.5" @click="$emit('close')">
        <img src="/images/logozemy.png" alt="Zemy" class="h-7 object-contain">
        <span class="text-xs font-semibold text-textMuted pt-1">Admin</span>
      </NuxtLink>
      <button
        @click="$emit('close')"
        class="lg:hidden p-1.5 text-textLight hover:text-text hover:bg-background rounded-lg transition-colors"
        title="Fermer le menu"
      >
        <Icon name="ph:x" class="w-5 h-5" />
      </button>
    </div>

    <nav class="flex-1 py-4 overflow-y-auto" aria-label="Navigation principale" @click="$emit('close')">
      <div v-for="group in groups" :key="group.title" class="mb-5">
        <p class="px-6 mb-1.5 text-xs font-semibold text-textMuted">{{ group.title }}</p>
        <NuxtLink
          v-for="item in group.items"
          :key="item.to"
          :to="item.to"
          :aria-current="isActive(item) ? 'page' : undefined"
          :class="[
            'relative flex items-center gap-3 mx-3 px-3 py-2 rounded-lg text-sm transition-colors',
            isActive(item)
              ? 'bg-accent-light text-text font-semibold'
              : 'text-textLight hover:bg-background hover:text-text'
          ]"
        >
          <span
            v-if="isActive(item)"
            class="absolute left-0 top-2 bottom-2 w-1 rounded-full bg-accent"
            aria-hidden="true"
          ></span>
          <Icon :name="item.icon" class="w-5 h-5 flex-shrink-0" :class="isActive(item) ? 'text-ink' : ''" />
          <span>{{ item.label }}</span>
        </NuxtLink>
      </div>
    </nav>
  </aside>
</template>

<script setup lang="ts">
defineProps({
  isOpen: {
    type: Boolean,
    default: false
  }
})

defineEmits(['close'])

interface NavItem {
  to: string
  label: string
  icon: string
  /** Actif seulement sur ce chemin exact (sinon aussi sur ses sous-pages). */
  exact?: boolean
}

const groups: { title: string; items: NavItem[] }[] = [
  {
    title: 'Activité',
    items: [
      { to: '/dashboard', label: "Vue d'ensemble", icon: 'ph:squares-four' },
      { to: '/users', label: 'Utilisateurs', icon: 'ph:users' },
      { to: '/verifications', label: 'Vérifications', icon: 'ph:shield-check' },
      { to: '/rides', label: 'Trajets', icon: 'ph:car' },
      { to: '/bookings', label: 'Réservations', icon: 'ph:ticket' },
      { to: '/parcels', label: 'Colis', icon: 'ph:package' },
      { to: '/vehicles', label: 'Véhicules', icon: 'ph:steering-wheel' },
      { to: '/notifications', label: 'Notifications', icon: 'ph:megaphone' },
      { to: '/promotions', label: 'Promotions', icon: 'ph:star' },
    ],
  },
  {
    title: 'Finances',
    items: [
      { to: '/payments', label: 'Paiements', icon: 'ph:credit-card' },
      { to: '/financial-settings', label: 'Commissions', icon: 'ph:money' },
      { to: '/refunds', label: 'Remboursements', icon: 'ph:receipt' },
      { to: '/payouts', label: 'Versements', icon: 'ph:hand-coins' },
    ],
  },
  {
    title: 'Support',
    items: [
      { to: '/support', label: 'Support client', icon: 'ph:chat-circle-dots', exact: true },
      { to: '/support/tickets', label: 'Tickets', icon: 'ph:ticket' },
      { to: '/branding', label: 'Marque et logo', icon: 'ph:paint-brush-broad' },
    ],
  },
]

const route = useRoute()

function isActive(item: NavItem) {
  const path = route.path.length > 1 ? route.path.replace(/\/+$/, '') : route.path
  if (item.exact) return path === item.to
  return path === item.to || path.startsWith(`${item.to}/`)
}
</script>
