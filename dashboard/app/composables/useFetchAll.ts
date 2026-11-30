/**
 * ==============================================================
 * Fichier :
 * useFetchAll.ts
 *
 * Description :
 * Charge TOUS les éléments d'une liste de l'API, page après page.
 * L'API renvoie 20 éléments par page : sans ce chargement complet, les
 * tableaux du dashboard n'affichaient que les 20 plus récents (et les
 * filtres, la sélection et les exports portaient sur ces 20 seulement).
 *
 * On demande 500 éléments par page (accepté pour les administrateurs depuis
 * la pagination ZemyPagination du backend) ; un backend plus ancien renvoie
 * 20 par page et on suit simplement les liens « next ».
 *
 * Projet :
 * Zemy
 * ==============================================================
 */

const PAGE_SIZE = 500
const MAX_PAGES = 400

export const useFetchAll = () => {
  const { fetchApi } = useApi()
  const config = useRuntimeConfig()
  const apiBase = String(config.public.apiBase || '')

  /** « https://…/api/rides/?page=2 » → « /rides/?page=2 » (relatif à l'URL de l'API). */
  function relatif(next: string): string {
    try {
      const url = new URL(next)
      const base = new URL(apiBase, url.origin)
      const prefix = base.pathname.replace(/\/+$/, '')
      const path = prefix && url.pathname.startsWith(prefix) ? url.pathname.slice(prefix.length) : url.pathname
      return `${path}${url.search}`
    } catch {
      return next
    }
  }

  function avecTaille(endpoint: string): string {
    if (/[?&]page_size=/.test(endpoint)) return endpoint
    return `${endpoint}${endpoint.includes('?') ? '&' : '?'}page_size=${PAGE_SIZE}`
  }

  async function fetchAll<T = any>(endpoint: string): Promise<T[]> {
    const items: T[] = []
    let url: string | null = avecTaille(endpoint)
    for (let page = 0; url && page < MAX_PAGES; page++) {
      const data: any = await fetchApi(url)
      if (Array.isArray(data)) return [...items, ...data]
      items.push(...((data?.results ?? []) as T[]))
      url = data?.next ? relatif(data.next) : null
    }
    return items
  }

  return { fetchAll }
}
