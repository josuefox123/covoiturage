<!--
==========================================================
Fichier :
login.vue

Description :
Composant / Vue de l'application Dashboard Zemy.

Projet :
Zemy
==========================================================
-->
<template>
  <div class="min-h-screen bg-background flex">
    <!-- Panneau gauche : la route Zemy -->
    <div class="hidden lg:flex lg:w-[44%] bg-ink text-white relative overflow-hidden flex-col justify-between p-12">
      <img src="/images/logozemy.png" alt="Zemy" class="h-9 w-fit object-contain" style="filter: brightness(0) invert(1);">

      <div class="relative z-10 max-w-sm">
        <h1 class="font-display text-4xl font-extrabold leading-tight">Administration Zemy</h1>
        <p class="mt-4 text-white/75 leading-relaxed">
          L'espace de l'équipe Zemy pour accompagner les voyageurs et les conducteurs, de la vérification au paiement.
        </p>

        <!-- Les trois missions de l'équipe, comme des étapes sur la route -->
        <ol class="mt-10 relative pl-8 space-y-7">
          <span class="absolute left-[7px] top-2 bottom-2 w-1.5 rounded-full bg-accent" aria-hidden="true"></span>
          <li v-for="step in steps" :key="step.title" class="relative">
            <span class="absolute -left-8 top-0.5 w-5 h-5 rounded-full bg-ink border-4 border-accent" aria-hidden="true"></span>
            <p class="font-semibold">{{ step.title }}</p>
            <p class="text-sm text-white/65">{{ step.text }}</p>
          </li>
        </ol>
      </div>

      <p class="text-xs text-white/50">Accès réservé aux administrateurs de la plateforme.</p>
    </div>

    <!-- Panneau droit : formulaire -->
    <div class="flex-1 flex flex-col items-center justify-center p-6 sm:p-10">
      <div class="lg:hidden flex items-center gap-2.5 mb-10 self-center">
        <img src="/images/logozemy.png" alt="Zemy" class="h-9 object-contain">
        <span class="text-sm font-semibold text-textMuted pt-1">Admin</span>
      </div>

      <div class="w-full max-w-sm">
        <div class="mb-8">
          <h2 class="font-display text-3xl font-extrabold text-text">Connexion</h2>
          <p class="text-textLight mt-2">Entrez vos identifiants d'administrateur.</p>
        </div>

        <form @submit.prevent="handleLogin" class="space-y-5">
          <div>
            <label for="login-identifier" class="block text-sm font-medium text-text mb-1.5">Téléphone ou email</label>
            <div class="relative">
              <div class="absolute left-3.5 top-1/2 -translate-y-1/2 text-textMuted">
                <Icon name="ph:user" class="w-5 h-5" />
              </div>
              <input
                id="login-identifier"
                v-model="form.identifier"
                type="text"
                placeholder="+229 01 23 45 67 89"
                required
                autocomplete="username"
                class="w-full pl-11 pr-4 py-3 rounded-lg border border-border bg-card focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary text-sm transition-colors placeholder:text-textMuted"
              />
            </div>
          </div>

          <div>
            <label for="login-password" class="block text-sm font-medium text-text mb-1.5">Mot de passe</label>
            <div class="relative">
              <div class="absolute left-3.5 top-1/2 -translate-y-1/2 text-textMuted">
                <Icon name="ph:lock-simple" class="w-5 h-5" />
              </div>
              <input
                id="login-password"
                v-model="form.password"
                :type="showPassword ? 'text' : 'password'"
                required
                autocomplete="current-password"
                class="w-full pl-11 pr-12 py-3 rounded-lg border border-border bg-card focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary text-sm transition-colors"
              />
              <button
                type="button"
                @click="showPassword = !showPassword"
                :aria-label="showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'"
                class="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-textMuted hover:text-text transition-colors"
              >
                <Icon :name="showPassword ? 'ph:eye-slash' : 'ph:eye'" class="w-5 h-5" />
              </button>
            </div>
          </div>

          <!-- Motif du retour à la connexion (session expirée, accès refusé...) -->
          <div
            v-if="reasonMsg && !errorMsg"
            role="status"
            class="flex items-start gap-2 p-3.5 bg-warning-light border border-warning/30 rounded-lg text-sm text-warning-dark"
          >
            <Icon name="ph:info-fill" class="flex-shrink-0 w-5 h-5" />
            <span>{{ reasonMsg }}</span>
          </div>

          <Transition name="fade">
            <div
              v-if="errorMsg"
              role="alert"
              class="flex items-start gap-2 p-3.5 bg-error-light border border-error/25 rounded-lg text-sm text-error"
            >
              <Icon name="ph:warning-circle-fill" class="flex-shrink-0 w-5 h-5" />
              <span>{{ errorMsg }}</span>
            </div>
          </Transition>

          <button
            type="submit"
            :disabled="loading"
            class="w-full py-3 px-4 bg-primary text-white font-semibold rounded-lg hover:bg-primary-dark transition-colors disabled:opacity-60 flex items-center justify-center gap-2"
          >
            <Icon v-if="loading" name="ph:spinner-gap" class="w-5 h-5 animate-spin" />
            <span>{{ loading ? 'Connexion…' : 'Se connecter' }}</span>
          </button>
        </form>

        <p class="text-center text-xs text-textMuted mt-10">Zemy &copy; {{ new Date().getFullYear() }}</p>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed } from 'vue'

definePageMeta({
  layout: 'auth',
  // Seule page de l'application accessible sans être connecté
  public: true,
})

const route = useRoute()
const auth = useAuth()
const { fetchApi } = useApi()

const form = reactive({ identifier: '', password: '' })
const loading = ref(false)
const errorMsg = ref('')
const showPassword = ref(false)

// Missions de l'équipe, affichées comme des étapes sur la route (panneau de gauche)
const steps = [
  { title: 'Vérifier', text: 'Identités, permis et véhicules des conducteurs.' },
  { title: 'Suivre', text: 'Trajets en cours, réservations et colis.' },
  { title: 'Régler', text: 'Paiements, remboursements et versements Mobile Money.' },
]

// Message affiché quand l'utilisateur a été renvoyé ici par le middleware ou par l'API
const REASON_MESSAGES: Record<string, string> = {
  expired: 'Votre session a expiré. Veuillez vous reconnecter.',
  forbidden: 'Accès refusé : ce compte n\'a pas les droits administrateur.',
  unreachable: 'Impossible de vérifier votre session : le serveur est injoignable.',
  password_changed: 'Mot de passe modifié : toutes vos sessions ont été fermées. Reconnectez-vous avec le nouveau mot de passe.',
}
const reasonMsg = computed(() => {
  const reason = route.query.reason
  return typeof reason === 'string' ? REASON_MESSAGES[reason] || '' : ''
})

async function handleLogin() {
  errorMsg.value = ''
  loading.value = true

  try {
    const res = await fetchApi<any>(
      '/auth/login/',
      {
        method: 'POST',
        body: { identifier: form.identifier, password: form.password },
      }
    )

    // Le backend n'autorise les routes admin qu'aux comptes is_staff (IsAdminUser)
    if (!res?.access || !res.user?.is_staff) {
      errorMsg.value = 'Accès refusé. Vous n\'avez pas les droits administrateur.'
      return
    }

    auth.setSession(res.access, res.user)
    form.password = ''

    await navigateTo(safeRedirectPath(route.query.redirect), { replace: true })
  } catch (e: any) {
    const data = e?.data
    errorMsg.value = data?.error || data?.detail || 'Identifiants invalides. Veuillez réessayer.'
  } finally {
    loading.value = false
  }
}
</script>

<style scoped>
.fade-enter-active,
.fade-leave-active {
  transition: all 0.2s ease;
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
  transform: translateY(-6px);
}
</style>
