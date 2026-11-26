/**
 * ==============================================================
 * Fichier :
 * 00.anti-clickjacking.client.ts
 *
 * Description :
 * Protection anti-clickjacking : le dashboard refuse de s'afficher dans
 * un cadre (iframe) d'un autre site, où un attaquant pourrait faire
 * cliquer un administrateur à son insu (valider un remboursement...).
 *
 * Complète l'en-tête nginx (X-Frame-Options / CSP frame-ancestors, voir
 * deploy/nginx/zemy-dashboard.conf), qui reste la protection principale.
 *
 * Projet :
 * Zemy
 * ==============================================================
 */
export default defineNuxtPlugin(() => {
  const top = window.top
  if (!top || top === window.self) return

  let sameOrigin = false
  try {
    sameOrigin = top.location.origin === window.location.origin
  } catch {
    sameOrigin = false // origine différente : lecture interdite par le navigateur
  }
  if (sameOrigin) return

  // Rien n'est affiché, donc rien n'est cliquable.
  document.documentElement.style.display = 'none'
  try {
    top.location.href = window.location.href
  } catch {
    // Navigation bloquée par le cadre (sandbox) : la page reste masquée.
  }
  throw createError({
    statusCode: 403,
    statusMessage: 'Affichage du dashboard dans un cadre externe interdit',
    fatal: true,
  })
})
