/**
 * ==============================================================
 * Fichier : useGoogleMaps.ts
 *
 * Description :
 * Charge une seule fois le script Google Maps (clé NUXT_PUBLIC_GOOGLE_MAPS_API_KEY)
 * et le partage entre les cartes du dashboard. Renvoie une promesse
 * résolue avec `window.google`, ou rejetée avec un message lisible.
 *
 * Projet : Zemy
 * ==============================================================
 */

const ID_SCRIPT = 'google-maps-script'
let chargement: Promise<any> | null = null

export const useGoogleMaps = () => {
  const config = useRuntimeConfig()
  const cle = (config.public.googleMapsApiKey as string) || ''

  const charger = (): Promise<any> => {
    if (!import.meta.client) return Promise.reject(new Error('Carte disponible seulement dans le navigateur.'))
    const w = window as any
    if (w.google?.maps) return Promise.resolve(w.google)
    if (!cle) {
      return Promise.reject(new Error("Carte indisponible : la clé Google Maps n'est pas configurée (NUXT_PUBLIC_GOOGLE_MAPS_API_KEY)."))
    }
    if (chargement) return chargement

    chargement = new Promise((resolve, reject) => {
      w.gm_authFailure = () => reject(new Error('Carte indisponible : Google Maps a refusé la clé pour ce domaine.'))
      const pret = () => (w.google?.maps ? resolve(w.google) : reject(new Error("Carte indisponible : Google Maps n'a pas pu être chargé.")))
      const existant = document.getElementById(ID_SCRIPT) as HTMLScriptElement | null
      if (existant) {
        // Script déjà ajouté par une autre carte : on attend qu'il soit prêt
        const debut = Date.now()
        const attente = setInterval(() => {
          if (w.google?.maps || Date.now() - debut > 15000) {
            clearInterval(attente)
            pret()
          }
        }, 200)
        return
      }
      const script = document.createElement('script')
      script.id = ID_SCRIPT
      script.src = `https://maps.googleapis.com/maps/api/js?key=${cle}`
      script.async = true
      script.defer = true
      script.onload = pret
      script.onerror = () => reject(new Error("Carte indisponible : Google Maps n'a pas pu être chargé."))
      document.head.appendChild(script)
    }).catch((e) => {
      chargement = null
      throw e
    })
    return chargement
  }

  /** Image de carte fixe centrée sur un point (aperçu dans une fiche). */
  const carteStatique = (lat: number, lng: number, largeur = 520, hauteur = 220) =>
    cle
      ? `https://maps.googleapis.com/maps/api/staticmap?center=${lat},${lng}&zoom=15&size=${largeur}x${hauteur}&scale=2&markers=color:0x2563EB%7C${lat},${lng}&key=${cle}`
      : ''

  return { charger, carteStatique, cleDisponible: !!cle }
}
