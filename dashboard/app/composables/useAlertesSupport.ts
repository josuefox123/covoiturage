/**
 * ==============================================================
 * Fichier : useAlertesSupport.ts
 *
 * Description :
 * Surveillance du support client, partagée par tout le dashboard :
 * - liste des conversations (rafraîchie toutes les 10 s, 4 s sur la page
 *   Support) et nombre de messages non lus ;
 * - à chaque NOUVEAU message d'un client : son d'alerte (coupable) et
 *   fenêtre « Répondre » en bas de l'écran, sur n'importe quelle page —
 *   sauf si la conversation est déjà ouverte à l'écran ;
 * - le nombre de non-lus sert aussi au titre de l'onglet (gabarit default.vue).
 *
 * Projet : Zemy
 * ==============================================================
 */
import { computed } from 'vue'
import { useNotificationSound } from './useNotificationSound'

export interface AlerteSupport {
  id: string
  conversationId: string
  nom: string
  apercu: string
  avatar?: string | null
  recuLe: number
}

const CLE_SON = 'zemy-support-son'
let minuterie: ReturnType<typeof setTimeout> | null = null
let demarre = false
let derniersVus = new Map<string, string>()
let initialise = false

export const apercuMessage = (m: any): string => {
  if (!m) return ''
  if (m.message_type === 'image') return '📷 Photo' + (m.content ? ` · ${m.content}` : '')
  if (m.message_type === 'location') return '📍 Position partagée'
  if (m.message_type === 'audio') return '🎤 Message vocal'
  if (m.message_type === 'file') return '📎 Fichier'
  return m.content || ''
}

export const nomClient = (c: any) => c?.participant_1_details?.full_name || c?.participant_1_details?.phone || 'Client'

export function useAlertesSupport() {
  const { fetchApi } = useApi()
  const { playAlarm } = useNotificationSound()
  const conversations = useState<any[]>('support:conversations', () => [])
  const charge = useState<boolean>('support:charge', () => false)
  const alertes = useState<AlerteSupport[]>('support:alertes', () => [])
  const conversationOuverte = useState<string | null>('support:ouverte', () => null)
  const pageSupport = useState<boolean>('support:page', () => false)
  const son = useState<boolean>('support:son', () => (import.meta.client ? localStorage.getItem(CLE_SON) !== 'non' : true))

  const nonLus = computed(() => conversations.value.reduce((n, c) => n + (c.unread_count || 0), 0))

  function basculerSon() {
    son.value = !son.value
    if (import.meta.client) localStorage.setItem(CLE_SON, son.value ? 'oui' : 'non')
    if (son.value) playAlarm()
  }

  function fermerAlerte(id: string) {
    alertes.value = alertes.value.filter((a) => a.id !== id)
  }

  /** Un message est « du client » s'il n'a pas été écrit par l'équipe. */
  const estDuClient = (c: any, m: any) => String(m?.sender_details?.id || m?.sender || '') === String(c?.participant_1_details?.id || c?.participant_1 || '')

  async function rafraichir() {
    try {
      const data: any = await fetchApi('/conversations/?type=support&page_size=200')
      const liste: any[] = Array.isArray(data) ? data : data?.results || []
      liste.sort((a, b) => new Date(b.last_message?.created_at || b.updated_at).getTime() - new Date(a.last_message?.created_at || a.updated_at).getTime())

      // Nouveaux messages de clients depuis le dernier passage
      const nouvelles: AlerteSupport[] = []
      for (const c of liste) {
        const m = c.last_message
        if (!m?.id) continue
        const avant = derniersVus.get(c.id)
        derniersVus.set(c.id, String(m.id))
        if (!initialise || avant === String(m.id) || !estDuClient(c, m) || m.is_read) continue
        if (conversationOuverte.value === c.id && pageSupport.value) continue
        nouvelles.push({
          id: `${c.id}-${m.id}`,
          conversationId: c.id,
          nom: nomClient(c),
          apercu: apercuMessage(m),
          avatar: c.participant_1_details?.avatar || null,
          recuLe: Date.now(),
        })
      }
      initialise = true
      conversations.value = liste
      charge.value = true

      if (nouvelles.length) {
        // Une seule fenêtre par conversation, la plus récente en haut, 3 au maximum
        const autres = alertes.value.filter((a) => !nouvelles.some((n) => n.conversationId === a.conversationId))
        alertes.value = [...nouvelles, ...autres].slice(0, 3)
        if (son.value) playAlarm()
      }
    } catch {
      // réseau : on réessaie au prochain passage
    }
  }

  function planifier() {
    if (minuterie) clearTimeout(minuterie)
    minuterie = setTimeout(async () => {
      await rafraichir()
      planifier()
    }, pageSupport.value ? 4000 : 10000)
  }

  /** À appeler une seule fois (gabarit du dashboard). */
  function demarrer() {
    if (demarre || !import.meta.client) return
    demarre = true
    rafraichir().then(planifier)
  }

  function arreter() {
    if (minuterie) clearTimeout(minuterie)
    minuterie = null
    demarre = false
    initialise = false
    derniersVus = new Map()
  }

  return { conversations, charge, alertes, nonLus, son, conversationOuverte, pageSupport, basculerSon, fermerAlerte, rafraichir, demarrer, arreter }
}

