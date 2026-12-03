/**
 * ==============================================================
 * Fichier :
 * useNavigation.ts
 *
 * Description :
 * Pages du dashboard, partagées par le menu latéral et la recherche de
 * l'en-tête (« Aller à une page »).
 *
 * Projet :
 * Zemy
 * ==============================================================
 */

export interface NavItem {
  to: string
  label: string
  icon: string
  /** Autres mots qui mènent à cette page dans la recherche. */
  keywords?: string
  /** Actif seulement sur ce chemin exact (sinon aussi sur ses sous-pages). */
  exact?: boolean
}

export interface NavGroup {
  title: string
  items: NavItem[]
}

export const navigationGroups: NavGroup[] = [
  {
    title: 'Activité',
    items: [
      { to: '/dashboard', label: "Vue d'ensemble", icon: 'ph:squares-four', keywords: 'accueil tableau de bord statistiques' },
      { to: '/users', label: 'Utilisateurs', icon: 'ph:users', keywords: 'passagers conducteurs comptes clients' },
      { to: '/verifications', label: 'Vérifications', icon: 'ph:shield-check', keywords: 'identité permis documents' },
      { to: '/signatures', label: 'Signatures', icon: 'ph:signature', keywords: 'cgu conditions confidentialité consentement accepté signé date de naissance' },
      { to: '/rides', label: 'Trajets', icon: 'ph:car', keywords: 'courses voyages' },
      { to: '/suivi', label: 'Suivi en direct', icon: 'ph:broadcast', keywords: 'carte position temps réel gps live où' },
      { to: '/bookings', label: 'Réservations', icon: 'ph:ticket', keywords: 'places' },
      { to: '/parcels', label: 'Colis', icon: 'ph:package', keywords: 'envois livraisons' },
      { to: '/vehicles', label: 'Véhicules', icon: 'ph:steering-wheel', keywords: 'voitures motos' },
      { to: '/notifications', label: 'Notifications', icon: 'ph:megaphone', keywords: 'annonces messages push' },
      { to: '/promotions', label: 'Promotions', icon: 'ph:star', keywords: 'codes réductions' },
    ],
  },
  {
    title: 'Finances',
    items: [
      { to: '/payments', label: 'Paiements', icon: 'ph:credit-card', keywords: 'transactions argent' },
      { to: '/financial-settings', label: 'Commissions', icon: 'ph:money', keywords: 'frais tarifs réglages' },
      { to: '/refunds', label: 'Remboursements', icon: 'ph:receipt', keywords: 'annulations' },
      { to: '/payouts', label: 'Versements', icon: 'ph:hand-coins', keywords: 'retraits conducteurs gains' },
    ],
  },
  {
    title: 'Support',
    items: [
      { to: '/support', label: 'Support client', icon: 'ph:chat-circle-dots', exact: true, keywords: 'aide discussion' },
      { to: '/support/tickets', label: 'Tickets', icon: 'ph:ticket', keywords: 'demandes réclamations' },
      { to: '/branding', label: 'Marque et logo', icon: 'ph:paint-brush-broad', keywords: 'couleurs image' },
    ],
  },
]

/** La page `item` est-elle celle affichée (ou l'une de ses sous-pages) ? */
export function isNavItemActive(item: NavItem, currentPath: string) {
  const path = currentPath.length > 1 ? currentPath.replace(/\/+$/, '') : currentPath
  if (item.exact) return path === item.to
  return path === item.to || path.startsWith(`${item.to}/`)
}

/** Minuscules sans accents, pour chercher « verif » et trouver « Vérifications ». */
function normalize(text: string) {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

/** Pages dont le nom ou les mots-clés contiennent la recherche. */
export function searchNavItems(query: string): NavItem[] {
  const q = normalize(query.trim())
  if (!q) return []
  const all = navigationGroups.flatMap((g) => g.items)
  const byLabel = all.filter((i) => normalize(i.label).includes(q))
  const byKeyword = all.filter((i) => !byLabel.includes(i) && normalize(i.keywords || '').includes(q))
  return [...byLabel, ...byKeyword].slice(0, 6)
}
