/**
 * ==============================================================
 * Fichier :
 * useAuth.ts
 *
 * Description :
 * Gestion de la session administrateur du dashboard Zemy :
 * - stockage du jeton JWT dans un cookie (SameSite=Strict, Secure en HTTPS),
 *   qui expire en même temps que le jeton ;
 * - contrôle local de l'expiration du jeton ;
 * - confirmation des droits administrateur par le backend (/auth/me/) ;
 * - déconnexion : révocation du jeton par le backend, puis rechargement complet
 *   pour purger les données en mémoire.
 *
 * Le contrôle côté navigateur ne protège que l'interface : la vraie
 * protection des données reste les permissions du backend (IsAdminUser).
 *
 * Projet :
 * Zemy
 * ==============================================================
 */

export interface AdminUser {
  id: string
  full_name?: string
  email?: string
  phone?: string
  is_staff: boolean
  is_superuser?: boolean
  /** Mot de passe provisoire : il doit être changé avant d'utiliser le dashboard. */
  doit_changer_mot_de_passe?: boolean
  [key: string]: unknown
}

/** Résultat d'une vérification de session. */
export type SessionStatus = 'ok' | 'missing' | 'expired' | 'forbidden' | 'unreachable'

const TOKEN_COOKIE = 'admin_token'
// Ancien cookie qui contenait tout le profil en clair : supprimé à chaque connexion/déconnexion.
const LEGACY_USER_COOKIE = 'user'
// Un jeton qui expire dans moins de 30 s est considéré comme déjà expiré.
const EXPIRY_MARGIN_MS = 30_000
// Pendant la navigation, les droits sont reconfirmés auprès du backend toutes les 5 minutes.
const REVALIDATE_AFTER_MS = 5 * 60_000

// Évite plusieurs redirections simultanées quand plusieurs requêtes échouent en même temps.
let redirecting = false

/* ==========================================================
   Cookies (accès direct et synchrone : l'app est 100 % client, ssr: false)
========================================================== */

function readCookie(name: string): string | null {
  if (!import.meta.client) return null
  const entry = document.cookie.split('; ').find((c) => c.startsWith(`${name}=`))
  if (!entry) return null
  try {
    const value = decodeURIComponent(entry.slice(name.length + 1))
    return value && value !== 'undefined' && value !== 'null' ? value : null
  } catch {
    return null
  }
}

function writeCookie(name: string, value: string | null, expiresAt?: number | null) {
  if (!import.meta.client) return
  const parts = [`${name}=${value ? encodeURIComponent(value) : ''}`, 'Path=/', 'SameSite=Strict']
  if (window.location.protocol === 'https:') parts.push('Secure')
  if (!value) parts.push('Max-Age=0')
  else if (expiresAt) parts.push(`Expires=${new Date(expiresAt).toUTCString()}`)
  document.cookie = parts.join('; ')
}

/* ==========================================================
   Jeton JWT
========================================================== */

/**
 * Décode la charge utile d'un JWT.
 * Aucune vérification de signature ici : c'est le rôle du backend.
 */
export function decodeJwtPayload(token: string | null | undefined): Record<string, any> | null {
  if (!token) return null
  try {
    const part = token.split('.')[1]
    if (!part) return null
    const base64 = part.replace(/-/g, '+').replace(/_/g, '/')
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=')
    const bytes = Uint8Array.from(atob(padded), (c) => c.charCodeAt(0))
    return JSON.parse(new TextDecoder().decode(bytes))
  } catch {
    return null
  }
}

/** Date d'expiration du jeton en millisecondes, ou null si elle est illisible. */
export function getTokenExpiry(token: string | null | undefined): number | null {
  const exp = decodeJwtPayload(token)?.exp
  return typeof exp === 'number' ? exp * 1000 : null
}

/** Vrai si le jeton est lisible et n'est pas (presque) expiré. */
export function isTokenUsable(token: string | null | undefined): boolean {
  const expiry = getTokenExpiry(token)
  return expiry !== null && expiry - Date.now() > EXPIRY_MARGIN_MS
}

/**
 * Chemin de retour après connexion : uniquement un chemin interne,
 * pour empêcher toute redirection vers un site externe (open redirect).
 */
export function safeRedirectPath(value: unknown, fallback = '/dashboard'): string {
  const path = Array.isArray(value) ? value[0] : value
  if (typeof path !== 'string' || !path.startsWith('/')) return fallback
  if (path.startsWith('//') || path.includes('\\')) return fallback
  if (/^\/login(\/|\?|#|$)/i.test(path)) return fallback
  return path
}

/* ==========================================================
   Composable
========================================================== */

export const useAuth = () => {
  const config = useRuntimeConfig()
  const apiBase = (config.public.apiBase as string) || 'http://localhost:8000/api'

  const user = useState<AdminUser | null>('auth:user', () => null)
  const lastCheck = useState<number>('auth:last-check', () => 0)

  /** Jeton courant (relu à chaque appel : une déconnexion dans un autre onglet est prise en compte). */
  const getToken = (): string | null => readCookie(TOKEN_COOKIE)

  /** Enregistre la session après une connexion réussie d'un administrateur. */
  const setSession = (token: string, profile: AdminUser) => {
    writeCookie(TOKEN_COOKIE, token, getTokenExpiry(token))
    writeCookie(LEGACY_USER_COOKIE, null)
    user.value = profile
    lastCheck.value = Date.now()
    redirecting = false
  }

  /** Supprime toute trace locale de la session. */
  const clearSession = () => {
    writeCookie(TOKEN_COOKIE, null)
    writeCookie(LEGACY_USER_COOKIE, null)
    user.value = null
    lastCheck.value = 0
  }

  /**
   * Vérifie qu'une session administrateur valide existe :
   * 1. jeton présent et non expiré (contrôle local, sans réseau) ;
   * 2. droits administrateur confirmés par le backend, au chargement de
   *    l'application puis toutes les 5 minutes (ou immédiatement avec force).
   */
  const ensureSession = async ({ force = false } = {}): Promise<SessionStatus> => {
    const token = getToken()
    if (!token) {
      if (user.value) clearSession()
      return 'missing'
    }
    if (!isTokenUsable(token)) {
      clearSession()
      return 'expired'
    }

    const recentlyChecked = !!user.value && Date.now() - lastCheck.value < REVALIDATE_AFTER_MS
    if (recentlyChecked && !force) return 'ok'

    try {
      const me = await $fetch<AdminUser>('/auth/me/', {
        baseURL: apiBase,
        headers: { Authorization: `Bearer ${token}` },
      })
      if (!me?.is_staff) {
        clearSession()
        return 'forbidden'
      }
      user.value = me
      lastCheck.value = Date.now()
      return 'ok'
    } catch (error: any) {
      const status = error?.response?.status ?? error?.statusCode
      if (status === 401 || status === 403) {
        clearSession()
        return 'expired'
      }
      // Backend injoignable : on garde l'accès seulement si les droits ont déjà
      // été confirmés pendant cette session et que le jeton est encore valide.
      return user.value ? 'ok' : 'unreachable'
    }
  }

  /** Renvoie vers la page de connexion avec un rechargement complet (purge des données en mémoire). */
  const redirectToLogin = (reason?: SessionStatus | string, returnTo?: string) => {
    if (!import.meta.client || redirecting) return
    redirecting = true
    const params = new URLSearchParams()
    if (reason) params.set('reason', reason)
    const target = safeRedirectPath(returnTo, '')
    if (target) params.set('redirect', target)
    const query = params.toString()
    window.location.replace(`/login${query ? `?${query}` : ''}`)
  }

  /**
   * Fait révoquer le jeton par le backend (sinon il resterait valable jusqu'à son
   * expiration). keepalive : la requête aboutit même si la page change entre-temps.
   */
  const revokeOnServer = async (token: string) => {
    try {
      await Promise.race([
        fetch(`${apiBase.replace(/\/+$/, '')}/auth/logout/`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: '{}',
          credentials: 'omit',
          keepalive: true,
        }),
        new Promise((resolve) => setTimeout(resolve, 3000)),
      ])
    } catch {
      // Backend injoignable : la session locale est de toute façon supprimée.
    }
  }

  /** Déconnexion volontaire : révocation côté serveur, puis purge locale et rechargement. */
  const logout = async () => {
    if (redirecting) return
    const token = getToken()
    clearSession()
    if (token) await revokeOnServer(token)
    redirectToLogin()
  }

  /**
   * Termine la session sans appel au backend, quand celui-ci l'a déjà fermée
   * (ex. après un changement de mot de passe), puis affiche le motif à la connexion.
   */
  const endSession = (reason: string) => {
    clearSession()
    redirectToLogin(reason)
  }

  /** Appelé quand le backend refuse le jeton (401) : session expirée ou révoquée. */
  const handleUnauthorized = () => {
    if (redirecting) return
    clearSession()
    redirectToLogin('expired', window.location.pathname + window.location.search)
  }

  /** Appelé sur un 403 : vérifie si l'utilisateur a perdu ses droits administrateur. */
  const handleForbidden = async () => {
    if (redirecting) return
    const status = await ensureSession({ force: true })
    if (status === 'forbidden' || status === 'expired' || status === 'missing') {
      redirectToLogin(status, window.location.pathname + window.location.search)
    }
  }

  return {
    user,
    getToken,
    setSession,
    clearSession,
    ensureSession,
    logout,
    endSession,
    handleUnauthorized,
    handleForbidden,
  }
}
