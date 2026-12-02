<!--
==========================================================
Fichier :
default.vue

Description :
Cadre du dashboard Zemy : sur grand écran, l'application est posée dans un
panneau blanc arrondi sur fond bleu lavande ; le menu à gauche, l'en-tête
et le contenu dans une zone gris-bleu à droite. Sur mobile, le menu
s'ouvre par-dessus le contenu.

L'en-tête propose « Aller à une page » : on tape « remb » et Entrée ouvre
les remboursements (touche « / » pour y accéder au clavier).

Projet :
Zemy
==========================================================
-->
<template>
  <div class="h-screen bg-canvas lg:p-4 overflow-hidden">
    <div class="flex h-full bg-card lg:rounded-panel lg:shadow-frame overflow-hidden relative">
      <!-- Menu -->
      <Sidebar :isOpen="isSidebarOpen" @close="isSidebarOpen = false" />

      <!-- Voile sombre derrière le menu sur mobile -->
      <Transition name="fade">
        <div
          v-if="isSidebarOpen"
          @click="isSidebarOpen = false"
          class="fixed inset-0 z-40 bg-ink/50 backdrop-blur-xs lg:hidden"
        ></div>
      </Transition>

      <!-- Sur grand écran : hauteur donnée par l'étirement flex (marges comprises), pas par h-full -->
      <div class="flex flex-col flex-1 min-w-0 h-full lg:h-auto bg-background lg:rounded-panel lg:my-3 lg:mr-3">
        <!-- En-tête -->
        <header class="flex items-center justify-between gap-3 px-3 sm:px-6 lg:px-8 pt-3 pb-3 sm:pt-5 sm:pb-4 flex-shrink-0">
          <div class="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              @click="isSidebarOpen = true"
              class="lg:hidden p-2 text-textLight hover:text-text bg-card rounded-xl shadow-card transition-colors"
              title="Ouvrir le menu"
            >
              <Icon name="ph:list" class="w-6 h-6" />
            </button>
            <img src="/images/logozemy.png" alt="Zemy" class="h-6 object-contain sm:hidden">
            <div class="hidden sm:block min-w-0">
              <p class="text-sm text-textMuted first-letter:uppercase truncate">{{ currentDate }}</p>
              <p class="text-lg font-bold text-text leading-tight truncate">Bonjour {{ firstName }}</p>
            </div>
          </div>

          <div class="flex items-center gap-2 sm:gap-3">
            <!-- Aller à une page -->
            <div class="relative hidden md:block">
              <label for="page-search" class="sr-only">Aller à une page</label>
              <Icon name="ph:magnifying-glass" class="w-4 h-4 text-textMuted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="page-search"
                ref="searchInput"
                v-model="query"
                type="search"
                autocomplete="off"
                placeholder="Aller à une page…"
                class="w-56 xl:w-72 bg-card rounded-xl pl-10 pr-10 py-2.5 text-sm text-text placeholder:text-textMuted shadow-card border border-transparent focus:border-primary/40 focus:outline-none focus:ring-4 focus:ring-primary/10 transition"
                role="combobox"
                aria-controls="page-search-results"
                :aria-expanded="showResults"
                @focus="searchFocused = true"
                @blur="onSearchBlur"
                @keydown.down.prevent="moveSelection(1)"
                @keydown.up.prevent="moveSelection(-1)"
                @keydown.enter.prevent="goTo(results[selected])"
                @keydown.esc="query = ''"
              >
              <kbd class="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-semibold text-textMuted bg-background border border-border rounded-md px-1.5" aria-hidden="true">/</kbd>
              <ul
                v-if="showResults"
                id="page-search-results"
                role="listbox"
                class="absolute right-0 mt-2 w-full bg-card rounded-xl shadow-frame border border-border py-1.5 z-30"
              >
                <li
                  v-for="(item, i) in results"
                  :key="item.to"
                  role="option"
                  :aria-selected="i === selected"
                  :class="['flex items-center gap-3 px-3 py-2 mx-1.5 rounded-lg text-sm cursor-pointer', i === selected ? 'bg-primary-light text-primary font-semibold' : 'text-text']"
                  @mousedown.prevent="goTo(item)"
                  @mouseenter="selected = i"
                >
                  <Icon :name="item.icon" class="w-4 h-4 flex-shrink-0" />
                  {{ item.label }}
                </li>
                <li v-if="!results.length" class="px-4 py-2 text-sm text-textMuted">Aucune page ne correspond à « {{ query }} ».</li>
              </ul>
            </div>

            <NuxtLink
              to="/notifications"
              class="w-10 h-10 sm:w-11 sm:h-11 flex items-center justify-center text-textLight hover:text-primary bg-card rounded-xl shadow-card transition-colors"
              title="Notifications"
            >
              <Icon name="ph:bell" class="w-5 h-5" />
            </NuxtLink>

            <NuxtLink
              to="/profile"
              class="flex items-center gap-2.5 bg-card rounded-xl shadow-card p-1.5 sm:pr-3 hover:ring-2 hover:ring-primary/15 transition"
              title="Mon profil"
            >
              <div class="w-8 h-8 rounded-lg bg-gradient-to-br from-primary to-[#4F8DFD] flex items-center justify-center text-white font-bold text-sm flex-shrink-0">
                {{ initial }}
              </div>
              <div class="hidden md:block text-left">
                <p class="text-sm font-semibold text-text leading-tight truncate max-w-[130px]">{{ authUser?.full_name || 'Administrateur' }}</p>
                <p class="text-[11px] text-textMuted truncate max-w-[130px]">{{ authUser?.is_superuser ? 'Super administrateur' : 'Administrateur' }}</p>
              </div>
            </NuxtLink>

            <button
              @click="handleLogout"
              class="w-10 h-10 sm:w-11 sm:h-11 flex items-center justify-center text-textLight hover:text-error bg-card rounded-xl shadow-card transition-colors"
              title="Se déconnecter"
            >
              <Icon name="ph:sign-out" class="w-5 h-5" />
            </button>
          </div>
        </header>

        <!-- Contenu -->
        <main class="flex-1 overflow-x-hidden overflow-y-auto px-3 sm:px-6 lg:px-8 pb-6">
          <slot />
        </main>

        <!-- Nouveaux messages au support : alerte sur toutes les pages -->
        <AlertesSupport />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, watch, computed, onMounted, onBeforeUnmount } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { searchNavItems, type NavItem } from '~/composables/useNavigation'

import AlertesSupport from '~/components/support/AlertesSupport.vue'
import { useAlertesSupport } from '~/composables/useAlertesSupport'

const { user: authUser, logout } = useAuth()

// Support client : surveillance des nouveaux messages et « (3) » dans le titre de l'onglet
const alertesSupport = useAlertesSupport()
useHead(computed(() => {
  // Lu ici pour que le titre se mette à jour dès que le nombre de non-lus change
  const n = alertesSupport.nonLus.value
  return {
    titleTemplate: (titre?: string) => {
      const base = titre && titre !== 'Zemy Admin' ? `${titre} · Zemy Admin` : 'Zemy Admin'
      return n > 0 ? `(${n}) ${base}` : base
    },
  }
}))
onMounted(() => alertesSupport.demarrer())
const route = useRoute()
const router = useRouter()

const isSidebarOpen = ref(false)

// Fermer le menu lors du changement de page
watch(() => route.path, () => {
  isSidebarOpen.value = false
})

const currentDate = computed(() => {
  return new Date().toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
})

const firstName = computed(() => (authUser.value?.full_name || '').trim().split(/\s+/)[0] || '')
const initial = computed(() => authUser.value?.full_name?.charAt(0)?.toUpperCase() || 'A')

// --- Aller à une page ---
const query = ref('')
const selected = ref(0)
const searchFocused = ref(false)
const searchInput = ref<HTMLInputElement | null>(null)
const results = computed(() => searchNavItems(query.value))
const showResults = computed(() => searchFocused.value && query.value.trim().length > 0)

watch(query, () => { selected.value = 0 })

function moveSelection(step: number) {
  if (!results.value.length) return
  selected.value = (selected.value + step + results.value.length) % results.value.length
}

function goTo(item?: NavItem) {
  if (!item) return
  query.value = ''
  searchInput.value?.blur()
  router.push(item.to)
}

function onSearchBlur() {
  // laisse le temps au clic sur un résultat d'être pris en compte
  setTimeout(() => { searchFocused.value = false }, 120)
}

/** « / » place le curseur dans la recherche (sauf pendant une saisie). */
function onKeydown(e: KeyboardEvent) {
  if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return
  const target = e.target as HTMLElement | null
  if (target && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))) return
  e.preventDefault()
  searchInput.value?.focus()
}

onMounted(() => window.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))

function handleLogout() {
  alertesSupport.arreter()
  logout()
}

// Fin de session (expiration, autre onglet…) : on arrête la surveillance du support
onBeforeUnmount(() => alertesSupport.arreter())
</script>
