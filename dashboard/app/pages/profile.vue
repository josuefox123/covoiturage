<!--
==========================================================
Fichier :
profile.vue (mon profil)

Description :
Profil de l'administrateur connecté : identité, informations personnelles
et changement du mot de passe. Pour le mot de passe : affichage du texte
saisi (œil), règles cochées en direct, solidité, erreurs du serveur
affichées sous le champ concerné (elles restent visibles), puis reconnexion
avec le nouveau mot de passe (toutes les sessions sont fermées).
Un compte au mot de passe provisoire arrive ici d'office.

Projet :
Zemy
==========================================================
-->
<template>
  <div class="pb-10">
    <ToastNotification
      :show="toast.show"
      :type="toast.type"
      :title="toast.title"
      :message="toast.message"
      @close="toast.show = false"
    />

    <div class="mb-5">
      <h1 class="text-2xl sm:text-3xl text-text">Mon profil</h1>
      <p class="text-sm text-textMuted mt-0.5">Vos informations et la sécurité de votre compte.</p>
    </div>

    <!-- Mot de passe provisoire : à changer d'abord -->
    <div
      v-if="motDePasseProvisoire"
      class="mb-5 flex items-start gap-3 rounded-card border border-amber-200 bg-warning-light px-4 py-3.5"
      role="alert"
    >
      <Icon name="ph:lock-key-bold" class="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
      <div>
        <p class="text-sm font-bold text-amber-900">Choisissez votre propre mot de passe</p>
        <p class="text-sm text-amber-900/90 mt-0.5">
          Ce compte a un mot de passe provisoire. Remplacez-le ci-dessous : vous vous reconnecterez ensuite
          avec le nouveau, et tout le dashboard s'ouvrira.
        </p>
      </div>
    </div>

    <!-- Identité -->
    <section class="bg-card rounded-card shadow-card p-5 sm:p-6 mb-5 flex flex-col sm:flex-row sm:items-center gap-4">
      <div class="w-16 h-16 rounded-2xl bg-primary text-white text-2xl font-display flex items-center justify-center shrink-0" aria-hidden="true">
        {{ initiales }}
      </div>
      <div class="min-w-0 flex-1">
        <div class="flex flex-wrap items-center gap-2">
          <p class="text-lg font-bold text-text truncate">{{ authUser?.full_name || 'Administrateur' }}</p>
          <span class="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-full bg-primary-light text-primary">
            <Icon name="ph:shield-check-fill" class="w-3.5 h-3.5" />
            {{ authUser?.is_superuser ? 'Super administrateur' : 'Administrateur' }}
          </span>
        </div>
        <p class="text-sm text-textMuted mt-1 break-words">
          {{ [authUser?.email, authUser?.phone].filter(Boolean).join(' · ') }}
        </p>
      </div>
    </section>

    <div class="grid grid-cols-1 lg:grid-cols-5 gap-5 items-start">
      <!-- Mot de passe -->
      <section
        class="bg-card rounded-card shadow-card overflow-hidden lg:col-span-3"
        :class="motDePasseProvisoire ? 'ring-2 ring-amber-300 lg:order-first' : 'lg:order-last'"
        aria-labelledby="titre-mdp"
      >
        <div class="px-5 sm:px-6 py-4 border-b border-border flex items-center gap-3">
          <div class="w-9 h-9 rounded-xl bg-secondary-light flex items-center justify-center shrink-0">
            <Icon name="ph:password-bold" class="w-5 h-5 text-secondary" />
          </div>
          <div>
            <h2 id="titre-mdp" class="text-base font-bold text-text">Mot de passe</h2>
            <p class="text-xs text-textMuted">Après le changement, toutes vos sessions sont fermées : reconnectez-vous.</p>
          </div>
        </div>

        <form class="p-5 sm:p-6 space-y-4" novalidate @submit.prevent="changePassword">
          <!-- Pour les gestionnaires de mots de passe -->
          <input type="text" name="username" autocomplete="username" :value="authUser?.email || authUser?.phone" class="hidden" aria-hidden="true" tabindex="-1" readonly>

          <div v-for="champ in CHAMPS" :key="champ.cle">
            <label :for="`mdp-${champ.cle}`" class="block text-sm font-semibold text-text mb-1.5">{{ champ.label }}</label>
            <div class="relative">
              <input
                :id="`mdp-${champ.cle}`"
                v-model="passwordForm[champ.cle]"
                :type="visible[champ.cle] ? 'text' : 'password'"
                :autocomplete="champ.autocomplete"
                :aria-invalid="!!erreurs[champ.cle]"
                :aria-describedby="erreurs[champ.cle] ? `erreur-${champ.cle}` : undefined"
                class="w-full h-11 pl-4 pr-12 rounded-xl border bg-background text-sm text-text focus:outline-none focus:ring-4 transition"
                :class="erreurs[champ.cle] ? 'border-error focus:ring-error/15' : 'border-border focus:ring-primary/10 focus:border-primary/50'"
                @input="erreurs[champ.cle] = ''; erreurGenerale = ''"
              >
              <button
                type="button"
                class="absolute right-1.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-lg flex items-center justify-center text-textMuted hover:text-primary hover:bg-primary-light transition-colors"
                :aria-label="visible[champ.cle] ? 'Masquer le mot de passe' : 'Afficher le mot de passe'"
                :aria-pressed="visible[champ.cle]"
                @click="visible[champ.cle] = !visible[champ.cle]"
              >
                <Icon :name="visible[champ.cle] ? 'ph:eye-slash' : 'ph:eye'" class="w-5 h-5" />
              </button>
            </div>
            <p v-if="erreurs[champ.cle]" :id="`erreur-${champ.cle}`" class="mt-1.5 text-sm text-error flex items-start gap-1.5">
              <Icon name="ph:warning-circle-fill" class="w-4 h-4 shrink-0 mt-0.5" /> {{ erreurs[champ.cle] }}
            </p>

            <!-- Solidité, sous le nouveau mot de passe -->
            <div v-if="champ.cle === 'new_password' && passwordForm.new_password" class="mt-2">
              <div class="flex gap-1" aria-hidden="true">
                <span v-for="n in 4" :key="n" class="h-1.5 flex-1 rounded-full transition-colors" :class="n <= solidite.niveau ? solidite.couleur : 'bg-border'"></span>
              </div>
              <p class="text-xs mt-1" :class="solidite.texte">Solidité : {{ solidite.libelle }}</p>
            </div>
          </div>

          <!-- Règles -->
          <ul class="rounded-2xl border border-border bg-background/60 p-3.5 space-y-1.5" aria-label="Règles du nouveau mot de passe">
            <li v-for="r in regles" :key="r.texte" class="flex items-center gap-2 text-sm" :class="r.ok ? 'text-success' : 'text-textLight'">
              <Icon :name="r.ok ? 'ph:check-circle-fill' : 'ph:circle'" class="w-4 h-4 shrink-0" />
              {{ r.texte }}
            </li>
            <li class="flex items-start gap-2 text-xs text-textMuted pt-1">
              <Icon name="ph:info" class="w-4 h-4 shrink-0" />
              Évitez aussi les mots de passe trop connus (« password1 », « 12345678 ») ou trop proches de votre nom ou de votre e-mail.
            </li>
          </ul>

          <p v-if="erreurGenerale" class="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800 flex items-start gap-2" role="alert">
            <Icon name="ph:x-circle-fill" class="w-4 h-4 shrink-0 mt-0.5 text-error" /> {{ erreurGenerale }}
          </p>

          <div class="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-1">
            <button type="button" class="btn-secondary w-full sm:w-auto" :disabled="passwordLoading" @click="viderMotsDePasse">Effacer</button>
            <button type="submit" class="btn-primary w-full sm:w-auto" :disabled="passwordLoading || !formulaireValide">
              <Icon :name="passwordLoading ? 'ph:spinner-gap' : 'ph:lock-key'" class="w-4 h-4" :class="{ 'animate-spin': passwordLoading }" />
              Changer le mot de passe
            </button>
          </div>
        </form>
      </section>

      <!-- Informations -->
      <section class="bg-card rounded-card shadow-card overflow-hidden lg:col-span-2" aria-labelledby="titre-infos">
        <div class="px-5 sm:px-6 py-4 border-b border-border flex items-center gap-3">
          <div class="w-9 h-9 rounded-xl bg-primary-light flex items-center justify-center shrink-0">
            <Icon name="ph:user-circle-bold" class="w-5 h-5 text-primary" />
          </div>
          <div>
            <h2 id="titre-infos" class="text-base font-bold text-text">Informations</h2>
            <p class="text-xs text-textMuted">Nom, e-mail et téléphone de connexion.</p>
          </div>
        </div>
        <form class="p-5 sm:p-6 space-y-4" @submit.prevent="updateProfile">
          <div>
            <label for="profil-nom" class="block text-sm font-semibold text-text mb-1.5">Nom complet</label>
            <input id="profil-nom" v-model="profileForm.full_name" type="text" autocomplete="name" class="w-full h-11 px-4 rounded-xl border border-border bg-background text-sm text-text focus:outline-none focus:ring-4 focus:ring-primary/10 focus:border-primary/50 transition">
          </div>
          <div>
            <label for="profil-email" class="block text-sm font-semibold text-text mb-1.5">E-mail</label>
            <input id="profil-email" v-model="profileForm.email" type="email" autocomplete="email" class="w-full h-11 px-4 rounded-xl border border-border bg-background text-sm text-text focus:outline-none focus:ring-4 focus:ring-primary/10 focus:border-primary/50 transition">
          </div>
          <div>
            <label for="profil-tel" class="block text-sm font-semibold text-text mb-1.5">Téléphone</label>
            <input id="profil-tel" v-model="profileForm.phone" type="tel" autocomplete="tel" class="w-full h-11 px-4 rounded-xl border border-border bg-background text-sm text-text focus:outline-none focus:ring-4 focus:ring-primary/10 focus:border-primary/50 transition">
          </div>
          <p v-if="erreurProfil" class="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800" role="alert">{{ erreurProfil }}</p>
          <div class="flex sm:justify-end pt-1">
            <button type="submit" class="btn-secondary w-full sm:w-auto" :disabled="profileLoading">
              <Icon :name="profileLoading ? 'ph:spinner-gap' : 'ph:floppy-disk'" class="w-4 h-4" :class="{ 'animate-spin': profileLoading }" />
              Enregistrer
            </button>
          </div>
        </form>
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted } from 'vue'

useHead({ title: 'Mon profil' })

const { fetchApi } = useApi()
const { user: authUser, endSession } = useAuth()

type CleMdp = 'old_password' | 'new_password' | 'confirm_password'
const CHAMPS: { cle: CleMdp; label: string; autocomplete: string }[] = [
  { cle: 'old_password', label: 'Mot de passe actuel', autocomplete: 'current-password' },
  { cle: 'new_password', label: 'Nouveau mot de passe', autocomplete: 'new-password' },
  { cle: 'confirm_password', label: 'Confirmer le nouveau mot de passe', autocomplete: 'new-password' },
]

const profileLoading = ref(false)
const passwordLoading = ref(false)
const erreurProfil = ref('')
const erreurGenerale = ref('')

const profileForm = reactive({ full_name: '', email: '', phone: '' })
const passwordForm = reactive<Record<CleMdp, string>>({ old_password: '', new_password: '', confirm_password: '' })
const visible = reactive<Record<CleMdp, boolean>>({ old_password: false, new_password: false, confirm_password: false })
const erreurs = reactive<Record<CleMdp, string>>({ old_password: '', new_password: '', confirm_password: '' })

const toast = reactive({ show: false, type: 'success' as 'success' | 'error' | 'warning' | 'info', title: '', message: '' })
function showToast(type: typeof toast.type, title: string, message = '') {
  toast.type = type; toast.title = title; toast.message = message; toast.show = true
}

const motDePasseProvisoire = computed(() => !!authUser.value?.doit_changer_mot_de_passe)
const initiales = computed(() => {
  const nom = String(authUser.value?.full_name || authUser.value?.email || 'A')
  return nom.split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((m) => m[0]).join('').toUpperCase()
})

// ── Règles du nouveau mot de passe (les mêmes que le serveur) ─────────────
const regles = computed(() => {
  const n = passwordForm.new_password
  return [
    { texte: '8 caractères au minimum', ok: n.length >= 8 },
    { texte: 'Pas uniquement des chiffres', ok: !!n && !/^\d+$/.test(n) },
    { texte: "Différent du mot de passe actuel", ok: !!n && n !== passwordForm.old_password },
    { texte: 'Les deux saisies sont identiques', ok: !!n && n === passwordForm.confirm_password },
  ]
})
const formulaireValide = computed(() => !!passwordForm.old_password && regles.value.every((r) => r.ok))

const solidite = computed(() => {
  const n = passwordForm.new_password
  let points = 0
  if (n.length >= 8) points++
  if (n.length >= 12) points++
  if (/[a-z]/.test(n) && /[A-Z]/.test(n)) points++
  if (/\d/.test(n)) points++
  if (/[^A-Za-z0-9]/.test(n)) points++
  const niveau = n.length < 8 ? 1 : Math.min(4, Math.max(1, points - 1))
  return [
    { libelle: 'trop faible', couleur: 'bg-error', texte: 'text-error' },
    { libelle: 'moyenne', couleur: 'bg-amber-500', texte: 'text-amber-700' },
    { libelle: 'bonne', couleur: 'bg-secondary', texte: 'text-secondary' },
    { libelle: 'excellente', couleur: 'bg-success', texte: 'text-success' },
  ].map((x, i) => ({ ...x, niveau: i + 1 }))[niveau - 1]
})

function viderMotsDePasse() {
  passwordForm.old_password = ''
  passwordForm.new_password = ''
  passwordForm.confirm_password = ''
  erreurs.old_password = erreurs.new_password = erreurs.confirm_password = ''
  erreurGenerale.value = ''
}

onMounted(() => {
  if (authUser.value) {
    profileForm.full_name = authUser.value.full_name || ''
    profileForm.email = authUser.value.email || ''
    profileForm.phone = authUser.value.phone || ''
  }
})

async function updateProfile() {
  erreurProfil.value = ''
  profileLoading.value = true
  try {
    const data: any = await fetchApi('/auth/update-profile/', {
      method: 'PUT',
      body: { full_name: profileForm.full_name, email: profileForm.email, phone: profileForm.phone },
    })
    if (authUser.value && data?.user) authUser.value = { ...authUser.value, ...data.user }
    showToast('success', 'Informations enregistrées')
  } catch (err: any) {
    erreurProfil.value = err?.data?.error || 'Impossible d’enregistrer vos informations. Vérifiez les champs puis réessayez.'
  } finally {
    profileLoading.value = false
  }
}

async function changePassword() {
  erreurGenerale.value = ''
  if (!passwordForm.old_password) {
    erreurs.old_password = 'Saisissez votre mot de passe actuel.'
    return
  }
  if (passwordForm.new_password !== passwordForm.confirm_password) {
    erreurs.confirm_password = 'Les deux saisies du nouveau mot de passe ne sont pas identiques.'
    return
  }
  if (!formulaireValide.value) {
    erreurs.new_password = 'Le nouveau mot de passe ne respecte pas encore toutes les règles ci-dessous.'
    return
  }

  passwordLoading.value = true
  try {
    const data = await fetchApi<{ reconnect_required?: boolean }>('/auth/change-password/', {
      method: 'POST',
      body: { old_password: passwordForm.old_password, new_password: passwordForm.new_password },
    })
    viderMotsDePasse()
    // Le serveur a fermé toutes les sessions de ce compte : reconnexion avec le nouveau mot de passe
    if (data?.reconnect_required) {
      endSession('password_changed')
      return
    }
    showToast('success', 'Mot de passe changé')
  } catch (err: any) {
    const message: string = err?.data?.error || ''
    // L'erreur va sous le champ concerné et reste affichée jusqu'à la prochaine saisie
    if (/ancien|actuel/i.test(message)) erreurs.old_password = message.replace("L'ancien mot de passe", 'Le mot de passe actuel')
    else if (message) erreurs.new_password = message
    else if (err?.status === 429 || err?.response?.status === 429) erreurGenerale.value = 'Trop de tentatives. Patientez une minute puis réessayez.'
    else erreurGenerale.value = 'Le serveur ne répond pas. Vérifiez votre connexion puis réessayez.'
  } finally {
    passwordLoading.value = false
  }
}
</script>

