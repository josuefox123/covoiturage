<!--
==========================================================
Fichier :
index.vue

Description :
Vue d'ensemble du dashboard Zemy, actualisée toutes les 30 secondes :
- bandeau : trajets en cours, réservations du jour, accès rapide aux
  vérifications en attente ;
- chiffres clés, courbe des 7 derniers jours (revenus ou trajets) ;
- à droite : paiements du mois, actions à traiter, activité récente,
  répartition passagers / conducteurs ;
- carte des trajets en cours.
Toutes les valeurs viennent de /dashboard/stats/ ; rien n'est inventé.

Projet :
Zemy
==========================================================
-->
<template>
  <div class="pb-6">
    <div class="flex items-center justify-between gap-4 mb-5">
      <div>
        <h1 class="text-2xl sm:text-3xl text-text">Vue d'ensemble</h1>
        <p class="text-sm text-textMuted mt-0.5">Mise à jour automatique toutes les 30 secondes</p>
      </div>
      <button
        @click="refreshData"
        :disabled="loading"
        class="flex items-center gap-2 bg-card text-primary px-4 py-2.5 rounded-xl text-sm font-bold shadow-card hover:bg-primary hover:text-white transition-colors disabled:opacity-70"
      >
        <Icon name="ph:arrows-clockwise" class="w-4 h-4" :class="{ 'animate-spin': loading }" />
        <span class="hidden sm:inline">Actualiser</span>
      </button>
    </div>

    <div class="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_340px] gap-6">
      <!-- Colonne principale -->
      <div class="space-y-6 min-w-0">
        <!-- Bandeau -->
        <section class="relative overflow-hidden rounded-panel bg-gradient-to-br from-primary via-[#2F6FF0] to-[#4F8DFD] text-white p-6 sm:p-8 min-h-[220px]">
          <span class="absolute -top-16 -right-10 w-64 h-64 rounded-full bg-white/10" aria-hidden="true"></span>
          <span class="absolute -bottom-24 right-40 w-56 h-56 rounded-full bg-white/5" aria-hidden="true"></span>
          <HeroIllustration class="hidden md:block absolute right-2 lg:right-6 bottom-0 h-[92%] max-h-[230px] w-auto" />

          <div class="relative md:max-w-[58%]">
            <p class="inline-flex items-center gap-2 text-xs font-semibold bg-white/15 rounded-full px-3 py-1">
              <span class="relative flex h-2 w-2">
                <span class="motion-safe:animate-ping absolute inline-flex h-full w-full rounded-full bg-accent opacity-75"></span>
                <span class="relative inline-flex rounded-full h-2 w-2 bg-accent"></span>
              </span>
              En direct
            </p>

            <template v-if="initialLoading">
              <div class="h-8 w-3/4 bg-white/20 rounded-lg mt-4 animate-pulse"></div>
              <div class="h-4 w-2/3 bg-white/15 rounded mt-3 animate-pulse"></div>
            </template>
            <template v-else>
              <h2 class="text-2xl sm:text-[28px] font-extrabold leading-tight mt-4 tracking-tight">{{ heroTitle }}</h2>
              <p class="text-white/85 mt-2 text-sm sm:text-base leading-relaxed">{{ heroText }}</p>
            </template>

            <div class="flex flex-wrap gap-3 mt-6">
              <a
                href="#carte-trajets"
                class="inline-flex items-center gap-2 bg-accent text-ink font-bold text-sm px-5 py-3 rounded-xl hover:bg-white transition-colors"
                @click.prevent="scrollToMap"
              >
                <Icon name="ph:map-trifold-fill" class="w-4 h-4" />
                Suivre sur la carte
              </a>
              <NuxtLink
                v-if="pendingVerifications > 0"
                to="/verifications"
                class="inline-flex items-center gap-2 bg-white/15 text-white font-bold text-sm px-5 py-3 rounded-xl hover:bg-white/25 transition-colors"
              >
                <Icon name="ph:shield-check-fill" class="w-4 h-4" />
                {{ plural(pendingVerifications, 'vérification à traiter', 'vérifications à traiter') }}
              </NuxtLink>
              <NuxtLink
                v-else
                to="/rides"
                class="inline-flex items-center gap-2 bg-white/15 text-white font-bold text-sm px-5 py-3 rounded-xl hover:bg-white/25 transition-colors"
              >
                <Icon name="ph:car-fill" class="w-4 h-4" />
                Voir les trajets
              </NuxtLink>
            </div>
          </div>
        </section>

        <!-- Chiffres clés -->
        <section aria-labelledby="titre-chiffres">
          <h2 id="titre-chiffres" class="text-lg font-bold text-text mb-3">Chiffres clés</h2>
          <div class="grid grid-cols-2 2xl:grid-cols-4 gap-3 sm:gap-4">
            <StatCard
              title="Utilisateurs"
              :value="stats?.users?.total || 0"
              icon="ph:users-fill"
              :detail="plural(stats?.users?.verified, 'compte vérifié', 'comptes vérifiés')"
              colorClass="bg-primary text-white"
              to="/users"
              :loading="initialLoading"
            />
            <StatCard
              title="Trajets en cours"
              :value="stats?.rides?.active || 0"
              icon="ph:car-fill"
              :detail="plural(stats?.rides?.today, 'trajet publié aujourd\'hui', 'trajets publiés aujourd\'hui')"
              colorClass="bg-accent text-ink"
              to="/rides"
              :loading="initialLoading"
            />
            <StatCard
              title="Réservations du jour"
              :value="stats?.bookings?.today || 0"
              icon="ph:ticket-fill"
              :detail="plural(stats?.bookings?.monthly, 'réservation ce mois-ci', 'réservations ce mois-ci')"
              colorClass="bg-ink text-white"
              to="/bookings"
              :loading="initialLoading"
            />
            <StatCard
              title="Colis envoyés"
              :value="stats?.parcels?.sent || 0"
              icon="ph:package-fill"
              :detail="plural(stats?.parcels?.delivered, 'colis livré', 'colis livrés')"
              colorClass="bg-secondary text-white"
              to="/parcels"
              :loading="initialLoading"
            />
          </div>
        </section>

        <RevenueChart
          :revenue="stats?.charts?.revenue_7d || []"
          :rides="stats?.charts?.rides_7d || []"
          :loading="initialLoading"
        />
      </div>

      <!-- Colonne de droite -->
      <aside class="space-y-6 min-w-0" aria-label="Finances et activité">
        <!-- Paiements du mois -->
        <section class="relative overflow-hidden rounded-panel bg-gradient-to-br from-sky-400 via-[#3B82F6] to-primary text-white p-6 shadow-active">
          <span class="absolute -right-12 -top-12 w-40 h-40 rounded-full bg-white/15" aria-hidden="true"></span>
          <span class="absolute -right-4 top-16 w-24 h-24 rounded-full bg-white/10" aria-hidden="true"></span>
          <div class="relative flex items-start justify-between">
            <p class="text-sm font-semibold text-white/90">Paiements reçus ce mois-ci</p>
            <Icon name="ph:wallet-fill" class="w-6 h-6 text-white/90" />
          </div>
          <p v-if="initialLoading" class="relative h-9 w-40 bg-white/25 rounded-lg mt-2 animate-pulse"></p>
          <p v-else class="relative mt-1 text-[32px] leading-tight font-display tabular-nums">
            {{ formatNumber(stats?.financials?.monthly_revenue) }}
            <span class="text-base font-bold text-white/85">FCFA</span>
          </p>
          <div class="relative mt-5 grid grid-cols-2 gap-3">
            <div class="bg-white/15 rounded-xl px-3 py-2.5">
              <p class="text-[11px] font-semibold text-white/85">Commissions Zemy</p>
              <p class="text-sm font-bold tabular-nums mt-0.5">{{ formatNumber(stats?.financials?.total_commission) }} F</p>
              <p class="text-[10px] text-white/75">depuis le lancement</p>
            </div>
            <div class="bg-white/15 rounded-xl px-3 py-2.5">
              <p class="text-[11px] font-semibold text-white/85">Remboursé</p>
              <p class="text-sm font-bold tabular-nums mt-0.5">{{ formatNumber(stats?.financials?.total_refunded) }} F</p>
              <p class="text-[10px] text-white/75">depuis le lancement</p>
            </div>
          </div>
          <NuxtLink to="/payments" class="relative mt-4 inline-flex items-center gap-1.5 text-sm font-bold text-white hover:text-accent transition-colors">
            Voir les paiements
            <Icon name="ph:arrow-up-right" class="w-4 h-4" />
          </NuxtLink>
        </section>

        <!-- À traiter -->
        <section aria-labelledby="titre-a-traiter">
          <h2 id="titre-a-traiter" class="sr-only">À traiter</h2>
          <div class="grid grid-cols-2 gap-3">
            <NuxtLink
              v-for="action in actions"
              :key="action.to"
              :to="action.to"
              class="group bg-card rounded-card shadow-card p-3.5 flex flex-col gap-3 hover:ring-2 hover:ring-primary/20 transition"
            >
              <div class="flex items-center justify-between">
                <span class="w-10 h-10 rounded-xl bg-primary-light text-primary flex items-center justify-center group-hover:bg-primary group-hover:text-white transition-colors">
                  <Icon :name="action.icon" class="w-5 h-5" />
                </span>
                <span
                  v-if="!initialLoading && action.count > 0"
                  class="min-w-[24px] h-6 px-1.5 rounded-full bg-error text-white text-xs font-bold flex items-center justify-center tabular-nums"
                >{{ action.count }}</span>
              </div>
              <div>
                <p class="text-sm font-bold text-text leading-tight">{{ action.label }}</p>
                <p class="text-xs text-textMuted mt-0.5">{{ action.count > 0 ? `${action.count} en attente` : 'Rien en attente' }}</p>
              </div>
            </NuxtLink>
          </div>
        </section>

        <RecentActivity :activities="stats?.activities || []" :loading="initialLoading" />

        <DistributionChart
          title="Passagers et conducteurs"
          :labels="['Passagers', 'Conducteurs']"
          :series="[stats?.users?.passengers || 0, stats?.users?.drivers || 0]"
          :colors="['#2563EB', '#FFC20E']"
          :loading="initialLoading"
        />
      </aside>
    </div>

    <!-- Carte des trajets en cours -->
    <div id="carte-trajets" class="mt-6 scroll-mt-4">
      <LiveMap :mapData="stats?.map_data || []" :loading="initialLoading" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted, computed } from 'vue'
import StatCard from '../../components/dashboard/StatCard.vue'
import RevenueChart from '../../components/dashboard/RevenueChart.vue'
import DistributionChart from '../../components/dashboard/DistributionChart.vue'
import RecentActivity from '../../components/dashboard/RecentActivity.vue'
import LiveMap from '../../components/dashboard/LiveMap.vue'
import HeroIllustration from '../../components/dashboard/HeroIllustration.vue'

const { fetchApi } = useApi()
const stats = ref<any>(null)
const loading = ref(false)
const initialLoading = ref(true)
let pollingInterval: any = null

const fr = new Intl.NumberFormat('fr-FR')
const formatNumber = (value: unknown) => fr.format(Math.round(Number(value) || 0))

/** « 3 vérifications en attente » ; rien si la valeur est inconnue. */
const plural = (count: number | undefined, one: string, many: string) => {
  if (count === undefined || count === null) return ''
  return `${fr.format(count)} ${count > 1 ? many : one}`
}

const pendingVerifications = computed(() => Number(stats.value?.users?.pending_verifications) || 0)

const heroTitle = computed(() => {
  const active = Number(stats.value?.rides?.active) || 0
  if (!active) return 'Aucun trajet en cours pour le moment'
  return `${plural(active, 'trajet', 'trajets')} en cours en ce moment`
})

const heroText = computed(() => {
  const bookings = Number(stats.value?.bookings?.today) || 0
  const rides = Number(stats.value?.rides?.today) || 0
  return `${plural(bookings, 'réservation', 'réservations')} et ${plural(rides, 'trajet publié', 'trajets publiés')} aujourd'hui.`
})

const actions = computed(() => [
  { to: '/verifications', label: 'Vérifications', icon: 'ph:identification-card-fill', count: pendingVerifications.value },
  { to: '/refunds', label: 'Remboursements', icon: 'ph:arrow-counter-clockwise', count: Number(stats.value?.financials?.pending_refunds) || 0 },
])

function scrollToMap() {
  document.getElementById('carte-trajets')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

const loadData = async (isInitial = false) => {
  if (isInitial) initialLoading.value = true
  else loading.value = true

  try {
    stats.value = await fetchApi('/dashboard/stats/')
  } catch (e) {
    console.error('Failed to load stats', e)
  } finally {
    initialLoading.value = false
    loading.value = false
  }
}

const refreshData = () => loadData(false)

onMounted(() => {
  loadData(true)
  // Actualisation toutes les 30 secondes, seulement si l'onglet est visible
  pollingInterval = setInterval(() => {
    if (document.visibilityState === 'visible') {
      loadData(false)
    }
  }, 30000)
})

onUnmounted(() => {
  if (pollingInterval) clearInterval(pollingInterval)
})
</script>
