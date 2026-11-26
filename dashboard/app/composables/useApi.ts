/**
 * ==============================================================
 * Fichier :
 * useApi.ts
 *
 * Description :
 * Composant ou logique de l'application Zemy.
 * Gère les appels API avec le token JWT et le bon Content-Type.
 * Toute réponse 401 (session expirée ou révoquée) déconnecte l'administrateur ;
 * une réponse 403 déclenche une revérification de ses droits.
 *
 * Projet :
 * Zemy
 * ==============================================================
 */

// Routes d'authentification : pas de jeton envoyé, et un 401 y signifie « identifiants invalides ».
const AUTH_ROUTES = ['/auth/login', '/auth/register', '/auth/verify-code']

export const useApi = () => {
  const config = useRuntimeConfig()
  const baseURL: string = (config.public.apiBase as string) || 'http://localhost:8000/api'
  const auth = useAuth()

  const fetchApi = <T = any>(endpoint: string, options: Record<string, any> = {}) => {
    const { headers: extraHeaders, body, onResponseError, ...restOptions } = options
    const headers: Record<string, string> = { ...(extraHeaders || {}) }

    const isAuthRoute = AUTH_ROUTES.some((route) => endpoint.includes(route))
    const token = auth.getToken()
    if (token && !isAuthRoute) {
      headers['Authorization'] = `Bearer ${token}`
    }

    // Auto-set Content-Type to JSON when body is a plain object (not FormData, not string)
    let finalBody = body
    if (body !== undefined && body !== null && !(body instanceof FormData) && typeof body !== 'string') {
      headers['Content-Type'] = 'application/json'
      finalBody = JSON.stringify(body)
    }

    return $fetch<T>(endpoint, {
      ...restOptions,
      baseURL,
      headers,
      body: finalBody,
      async onResponseError(context: any) {
        if (!isAuthRoute) {
          const status = context.response?.status
          if (status === 401) auth.handleUnauthorized()
          else if (status === 403) void auth.handleForbidden()
        }
        if (typeof onResponseError === 'function') {
          await onResponseError(context)
        }
      },
    })
  }

  const logout = () => auth.logout()

  return { fetchApi, logout }
}
