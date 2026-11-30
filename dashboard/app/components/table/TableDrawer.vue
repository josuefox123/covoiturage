<!--
==========================================================
Fichier :
TableDrawer.vue

Description :
Panneau de détail qui s'ouvre à droite au clic sur une ligne d'un tableau :
en-tête (titre, sous-titre, pastilles), sections de champs « libellé /
valeur », contenu libre (slot par défaut) et actions en bas (slot
#actions). Fermeture par la croix, le fond ou la touche Échap.

Projet :
Zemy
==========================================================
-->
<template>
  <Teleport to="body">
    <Transition name="drawer">
      <div v-if="show" class="fixed inset-0 z-50 flex justify-end" @keydown.esc="$emit('close')">
        <div class="absolute inset-0 bg-ink/40 backdrop-blur-[2px]" @click="$emit('close')"></div>
        <aside
          ref="panel"
          class="drawer-panel relative w-full max-w-md h-full bg-card shadow-frame flex flex-col"
          role="dialog"
          aria-modal="true"
          :aria-label="title"
          tabindex="-1"
        >
          <header class="px-6 pt-6 pb-5 border-b border-border">
            <div class="flex items-start gap-4">
              <div v-if="icon || initial" class="w-12 h-12 rounded-2xl bg-primary-light text-primary flex items-center justify-center flex-shrink-0 overflow-hidden font-bold text-lg">
                <img v-if="image" :src="image" alt="" class="w-full h-full object-cover">
                <Icon v-else-if="icon" :name="icon" class="w-6 h-6" />
                <span v-else>{{ initial }}</span>
              </div>
              <div class="min-w-0 flex-1">
                <h2 class="text-lg font-bold text-text leading-tight break-words">{{ title }}</h2>
                <p v-if="subtitle" class="text-sm text-textMuted mt-0.5 break-words">{{ subtitle }}</p>
                <div v-if="badges?.length" class="flex flex-wrap gap-1.5 mt-2">
                  <TableBadge v-for="b in badges" :key="b.label" :tone="b.tone">{{ b.label }}</TableBadge>
                </div>
              </div>
              <button type="button" class="w-9 h-9 -mr-2 -mt-1 rounded-lg flex items-center justify-center text-textMuted hover:text-text hover:bg-background" aria-label="Fermer" @click="$emit('close')">
                <Icon name="ph:x" class="w-5 h-5" />
              </button>
            </div>
          </header>

          <div class="flex-1 overflow-y-auto px-6 py-5 space-y-6">
            <section v-for="section in sections" :key="section.title">
              <h3 class="text-xs font-semibold text-textMuted mb-2">{{ section.title }}</h3>
              <dl class="rounded-2xl border border-border divide-y divide-border/70">
                <div v-for="item in section.items.filter(i => i.value !== undefined && i.value !== null)" :key="item.label" class="flex items-start justify-between gap-4 px-4 py-2.5">
                  <dt class="text-sm text-textLight flex-shrink-0">{{ item.label }}</dt>
                  <dd class="text-sm text-right min-w-0 break-words" :class="[item.strong ? 'font-bold text-text' : 'font-medium text-text', item.mono ? 'font-mono text-xs' : '']">
                    <TableBadge v-if="item.tone" :tone="item.tone">{{ item.value }}</TableBadge>
                    <a v-else-if="item.href" :href="item.href" class="text-primary hover:underline" target="_blank" rel="noopener">{{ item.value }}</a>
                    <template v-else>{{ item.value === null || item.value === '' ? '—' : item.value }}</template>
                  </dd>
                </div>
              </dl>
            </section>
            <slot />
          </div>

          <footer v-if="$slots.actions" class="px-6 py-4 border-t border-border bg-background/60 flex flex-wrap justify-end gap-2">
            <slot name="actions" />
          </footer>
        </aside>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import type { DrawerItem, DrawerSection } from '~/composables/useDataTable'

const props = defineProps<{
  show: boolean
  title: string
  subtitle?: string
  icon?: string
  image?: string
  initial?: string
  badges?: { label: string; tone?: DrawerItem['tone'] }[]
  sections: DrawerSection[]
}>()
defineEmits<{ close: [] }>()

const panel = ref<HTMLElement | null>(null)
watch(() => props.show, async (v) => {
  if (v) {
    await nextTick()
    panel.value?.focus()
  }
})
</script>

<style scoped>
.drawer-enter-active,
.drawer-leave-active {
  transition: opacity 0.2s ease;
}
.drawer-enter-active .drawer-panel,
.drawer-leave-active .drawer-panel {
  transition: transform 0.22s ease;
}
.drawer-enter-from,
.drawer-leave-to {
  opacity: 0;
}
.drawer-enter-from .drawer-panel,
.drawer-leave-to .drawer-panel {
  transform: translateX(100%);
}
@media (prefers-reduced-motion: reduce) {
  .drawer-enter-active .drawer-panel,
  .drawer-leave-active .drawer-panel {
    transition: none;
  }
}
</style>
