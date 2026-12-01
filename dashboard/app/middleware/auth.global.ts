/**
 * ==============================================================
 * Fichier :
 * auth.global.ts
 *
 * Description :
 * Middleware global de protection des routes du dashboard admin.
 * Par défaut, TOUTES les pages exigent une session administrateur valide :
 * jeton présent, non expiré, et droits admin confirmés par le backend.
 * Une page publique doit le déclarer avec definePageMeta({ public: true }).
 *
 * Projet :
 * Zemy
 * ==============================================================
 */

// Pages statiques du site vitrine (dossier public/), servies hors de l'application.
const STATIC_PUBLIC_PATHS = new Set(['/', '/about', '/download', '/contact', '/landing', '/landing/index.html'])

export default defineNuxtRouteMiddleware(async (to) => {
  if (import.meta.server) return

  const auth = useAuth()
  const path = to.path.length > 1 ? to.path.replace(/\/+$/, '') : to.path

  // Page de connexion : si la session est déjà valide, on envoie directement vers la destination.
  if (to.meta.public) {
    if (to.name === 'login' && auth.getToken() && (await auth.ensureSession()) === 'ok') {
      return navigateTo(safeRedirectPath(to.query.redirect), { replace: true })
    }
    return
  }

  if (STATIC_PUBLIC_PATHS.has(path)) return

  const status = await auth.ensureSession()
  if (status === 'ok') {
    // Compte au mot de passe provisoire : on choisit d'abord son propre mot de passe
    if (auth.user.value?.doit_changer_mot_de_passe && path !== '/profile') {
      return navigateTo({ path: '/profile', query: { premiere: '1' } }, { replace: true })
    }
    return
  }

  const query: Record<string, string> = { redirect: to.fullPath }
  if (status !== 'missing') query.reason = status
  return navigateTo({ path: '/login', query }, { replace: true })
})
