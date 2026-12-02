/**
 * ==============================================================
 * Fichier : useAideVerification.ts
 *
 * Description :
 * Aide automatique à la vérification d'identité, 100 % dans le navigateur
 * de l'administrateur (les documents ne sont envoyés à aucun service) :
 * - qualité de chaque photo : netteté, luminosité, résolution ;
 * - comparaison des visages (selfie ↔ photo de la pièce) avec face-api,
 *   bibliothèque libre (modèles chargés une fois depuis jsDelivr) ;
 * - lecture du texte de la pièce (OCR) avec tesseract.js : le nom du compte
 *   y figure-t-il ? quelles dates y sont lues ?
 * Ce sont des indications : la décision reste celle de l'administrateur.
 *
 * Projet : Zemy
 * ==============================================================
 */
import { ref } from 'vue'

const MODELES_VISAGES = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.15/model/'

export type Ton = 'ok' | 'attention' | 'probleme' | 'info'
export interface Constat { libelle: string; detail?: string; ton: Ton }
export interface QualitePhoto { cle: string; titre: string; largeur: number; hauteur: number; constats: Constat[] }
export interface ResultatAide {
  qualite: QualitePhoto[]
  visages: Constat[]
  texte: Constat[]
  texteLu: string
}

let faceApiPromesse: Promise<any> | null = null

async function chargerFaceApi() {
  if (!faceApiPromesse) {
    faceApiPromesse = (async () => {
      const faceapi: any = await import('@vladmandic/face-api')
      try { await faceapi.tf.setBackend('webgl') } catch { await faceapi.tf.setBackend('cpu') }
      await faceapi.tf.ready()
      await Promise.all([
        faceapi.nets.ssdMobilenetv1.loadFromUri(MODELES_VISAGES),
        faceapi.nets.faceLandmark68Net.loadFromUri(MODELES_VISAGES),
        faceapi.nets.faceRecognitionNet.loadFromUri(MODELES_VISAGES),
      ])
      return faceapi
    })().catch((e) => { faceApiPromesse = null; throw e })
  }
  return faceApiPromesse
}

/** Télécharge l'image (lien signé) et la décode localement, sans « teinter » le canevas. */
async function chargerImage(url: string): Promise<HTMLImageElement> {
  const reponse = await fetch(url)
  if (!reponse.ok) throw new Error(`Image indisponible (${reponse.status})`)
  const lien = URL.createObjectURL(await reponse.blob())
  const img = new Image()
  img.decoding = 'async'
  await new Promise<void>((ok, ko) => { img.onload = () => ok(); img.onerror = () => ko(new Error('Image illisible')); img.src = lien })
  return img
}

/** Netteté (variance du laplacien), luminosité moyenne et résolution d'une photo. */
function analyserQualite(img: HTMLImageElement): Constat[] {
  const echelle = Math.min(1, 800 / Math.max(img.naturalWidth, img.naturalHeight))
  const l = Math.max(1, Math.round(img.naturalWidth * echelle))
  const h = Math.max(1, Math.round(img.naturalHeight * echelle))
  const canevas = document.createElement('canvas')
  canevas.width = l
  canevas.height = h
  const ctx = canevas.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(img, 0, 0, l, h)
  const { data } = ctx.getImageData(0, 0, l, h)
  const gris = new Float32Array(l * h)
  let somme = 0
  for (let i = 0; i < l * h; i++) {
    const g = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2]
    gris[i] = g
    somme += g
  }
  const luminosite = somme / (l * h)
  let n = 0, moyenne = 0, m2 = 0
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < l - 1; x++) {
      const i = y * l + x
      const lap = gris[i - l] + gris[i + l] + gris[i - 1] + gris[i + 1] - 4 * gris[i]
      n++
      const d = lap - moyenne
      moyenne += d / n
      m2 += d * (lap - moyenne)
    }
  }
  const nettete = n > 1 ? m2 / (n - 1) : 0
  const constats: Constat[] = []
  const petit = Math.min(img.naturalWidth, img.naturalHeight)
  constats.push(petit < 480
    ? { libelle: 'Image petite', detail: `${img.naturalWidth} × ${img.naturalHeight} px : détails difficiles à lire`, ton: 'attention' }
    : { libelle: 'Résolution suffisante', detail: `${img.naturalWidth} × ${img.naturalHeight} px`, ton: 'ok' })
  constats.push(nettete < 40
    ? { libelle: 'Photo floue', detail: 'Le texte et le visage risquent d’être illisibles', ton: 'probleme' }
    : nettete < 90
      ? { libelle: 'Netteté moyenne', ton: 'attention' }
      : { libelle: 'Photo nette', ton: 'ok' })
  constats.push(luminosite < 55
    ? { libelle: 'Photo trop sombre', ton: 'attention' }
    : luminosite > 242
      ? { libelle: 'Photo surexposée (trop claire)', ton: 'attention' }
      : { libelle: 'Luminosité correcte', ton: 'ok' })
  return constats
}

/** Plus grand visage d'une image, avec son empreinte (descripteur). */
async function visagePrincipal(faceapi: any, img: HTMLImageElement) {
  const visages = await faceapi
    .detectAllFaces(img, new faceapi.SsdMobilenetv1Options({ minConfidence: 0.4 }))
    .withFaceLandmarks()
    .withFaceDescriptors()
  if (!visages?.length) return { visage: null, nombre: 0 }
  const tri = [...visages].sort((a: any, b: any) => b.detection.box.area - a.detection.box.area)
  return { visage: tri[0], nombre: visages.length }
}

function comparer(faceapi: any, a: any, b: any, libelle: string): Constat {
  const distance = faceapi.euclideanDistance(a.descriptor, b.descriptor)
  const ressemblance = Math.max(0, Math.round((1 - distance) * 100))
  if (distance < 0.5) return { libelle: `${libelle} : même personne probable`, detail: `Ressemblance ${ressemblance} %`, ton: 'ok' }
  if (distance < 0.62) return { libelle: `${libelle} : ressemblance incertaine`, detail: `Ressemblance ${ressemblance} % — regardez attentivement`, ton: 'attention' }
  return { libelle: `${libelle} : visages différents`, detail: `Ressemblance ${ressemblance} %`, ton: 'probleme' }
}

const sansAccents = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase()

/** Le nom du compte est-il lisible sur la pièce ? Quelles dates y figurent ? */
function analyserTexte(texte: string, nomCompte: string): Constat[] {
  const constats: Constat[] = []
  const propre = sansAccents(texte)
  if (propre.replace(/[^A-Z0-9]/g, '').length < 15) {
    return [{ libelle: 'Texte de la pièce illisible', detail: 'Photo floue, de biais ou trop petite : vérifiez à l’œil', ton: 'attention' }]
  }
  const mots = sansAccents(nomCompte).split(/[^A-Z]+/).filter((m) => m.length >= 3)
  if (mots.length) {
    const trouves = mots.filter((m) => propre.includes(m))
    constats.push(trouves.length === mots.length
      ? { libelle: 'Nom du compte trouvé sur la pièce', detail: trouves.join(' '), ton: 'ok' }
      : trouves.length
        ? { libelle: 'Nom en partie trouvé sur la pièce', detail: `Trouvé : ${trouves.join(' ')} · absent : ${mots.filter((m) => !trouves.includes(m)).join(' ')}`, ton: 'attention' }
        : { libelle: 'Nom du compte introuvable sur la pièce', detail: `Cherché : ${mots.join(' ')}`, ton: 'probleme' })
  }
  const dates = [...propre.matchAll(/\b(\d{2})[./\-\s](\d{2})[./\-\s](\d{4})\b/g)]
    .map((m) => new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1])))
    .filter((d) => !Number.isNaN(d.getTime()) && d.getFullYear() > 1900 && d.getFullYear() < 2100)
  if (dates.length) {
    const plusTardive = new Date(Math.max(...dates.map((d) => d.getTime())))
    const lisible = plusTardive.toLocaleDateString('fr-FR')
    constats.push(plusTardive < new Date()
      ? { libelle: 'La pièce semble expirée', detail: `Date la plus récente lue : ${lisible} (à confirmer à l’œil)`, ton: 'probleme' }
      : { libelle: 'Date de validité dans le futur', detail: `Date la plus récente lue : ${lisible}`, ton: 'ok' })
  } else {
    constats.push({ libelle: 'Aucune date lue sur la pièce', detail: 'Vérifiez la date d’expiration à l’œil', ton: 'info' })
  }
  return constats
}

export function useAideVerification() {
  const etape = ref('')
  const enCours = ref(false)
  const erreur = ref('')
  const resultat = ref<ResultatAide | null>(null)

  async function analyser(documents: { cle: string; titre: string; url: string | null }[], nomCompte: string) {
    enCours.value = true
    erreur.value = ''
    resultat.value = null
    const res: ResultatAide = { qualite: [], visages: [], texte: [], texteLu: '' }
    try {
      etape.value = 'Chargement des photos…'
      const images: Record<string, HTMLImageElement> = {}
      for (const d of documents) {
        if (!d.url) continue
        try {
          images[d.cle] = await chargerImage(d.url)
          res.qualite.push({ cle: d.cle, titre: d.titre, largeur: images[d.cle].naturalWidth, hauteur: images[d.cle].naturalHeight, constats: analyserQualite(images[d.cle]) })
        } catch (e: any) {
          res.qualite.push({ cle: d.cle, titre: d.titre, largeur: 0, hauteur: 0, constats: [{ libelle: 'Photo impossible à charger', detail: e?.message, ton: 'probleme' }] })
        }
      }

      // Visages
      etape.value = 'Comparaison des visages (premier usage : téléchargement du modèle, ~13 Mo)…'
      try {
        const faceapi = await chargerFaceApi()
        const selfie = images.selfie ? await visagePrincipal(faceapi, images.selfie) : { visage: null, nombre: 0 }
        const piece = images.id_front ? await visagePrincipal(faceapi, images.id_front) : { visage: null, nombre: 0 }
        const avecPiece = images.selfie_id ? await visagePrincipal(faceapi, images.selfie_id) : { visage: null, nombre: 0 }
        if (!selfie.visage) res.visages.push({ libelle: 'Aucun visage détecté sur le selfie', ton: 'probleme' })
        else if (selfie.nombre > 1) res.visages.push({ libelle: `${selfie.nombre} visages sur le selfie`, detail: 'Le plus grand a été utilisé', ton: 'attention' })
        if (!piece.visage) res.visages.push({ libelle: 'Aucun visage détecté sur la pièce (recto)', detail: 'Photo de la pièce trop petite ou floue ?', ton: 'attention' })
        if (selfie.visage && piece.visage) res.visages.push(comparer(faceapi, selfie.visage, piece.visage, 'Selfie ↔ pièce'))
        if (selfie.visage && avecPiece.visage) res.visages.push(comparer(faceapi, selfie.visage, avecPiece.visage, 'Selfie ↔ selfie avec la pièce'))
      } catch {
        res.visages.push({ libelle: 'Comparaison des visages indisponible', detail: 'Modèle non chargé (connexion ?) : comparez à l’œil', ton: 'info' })
      }

      // Texte de la pièce
      if (images.id_front) {
        etape.value = 'Lecture du texte de la pièce…'
        try {
          const { createWorker }: any = await import('tesseract.js')
          const lecteur = await createWorker('fra')
          const lus: string[] = []
          for (const cle of ['id_front', 'id_back']) {
            if (!images[cle]) continue
            const { data } = await lecteur.recognize(images[cle])
            lus.push(data?.text || '')
          }
          await lecteur.terminate()
          res.texteLu = lus.join('\n').trim()
          res.texte = analyserTexte(res.texteLu, nomCompte)
        } catch {
          res.texte = [{ libelle: 'Lecture du texte indisponible', detail: 'Vérifiez le nom et la date à l’œil', ton: 'info' }]
        }
      }
      resultat.value = res
    } catch (e: any) {
      erreur.value = e?.message || 'Analyse impossible.'
    } finally {
      enCours.value = false
      etape.value = ''
    }
  }

  return { analyser, etape, enCours, erreur, resultat }
}
