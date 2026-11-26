/**
 * ==============================================================
 * Fichier : polices.ts
 *
 * Description :
 * Police de l'application : Figtree (licence libre OFL, fichiers dans
 * assets/fonts). Ses proportions sont presque celles de Roboto (largeur
 * +1 %, même hauteur de ligne) : les textes gardent leur place à l'écran.
 *
 * Une graisse = un fichier, nommé par son nom PostScript (« Figtree-Bold »),
 * ce qui fonctionne tel quel sur Android, iOS et le web.
 *
 * Projet : Zemy
 * ==============================================================
 */
import { createContext, useContext } from 'react';

export const POLICES_ZEMY = {
  'Figtree-Regular': require('../../../assets/fonts/Figtree-Regular.ttf'),
  'Figtree-Medium': require('../../../assets/fonts/Figtree-Medium.ttf'),
  'Figtree-SemiBold': require('../../../assets/fonts/Figtree-SemiBold.ttf'),
  'Figtree-Bold': require('../../../assets/fonts/Figtree-Bold.ttf'),
  'Figtree-ExtraBold': require('../../../assets/fonts/Figtree-ExtraBold.ttf'),
  'Figtree-Black': require('../../../assets/fonts/Figtree-Black.ttf'),
};

export type PoliceZemy = keyof typeof POLICES_ZEMY;

/** Fichier Figtree correspondant à une graisse React Native ('700', 'bold', 600…). */
export function policeSelonGraisse(graisse?: string | number | null): PoliceZemy {
  const n = graisse === 'bold' ? 700 : graisse === 'normal' || graisse == null ? 400 : Number(graisse) || 400;
  if (n >= 900) return 'Figtree-Black';
  if (n >= 800) return 'Figtree-ExtraBold';
  if (n >= 700) return 'Figtree-Bold';
  if (n >= 600) return 'Figtree-SemiBold';
  if (n >= 500) return 'Figtree-Medium';
  return 'Figtree-Regular';
}

/** Vrai quand les polices sont chargées ; sinon les textes gardent la police du téléphone. */
export const PolicesPretesContext = createContext(false);

export function usePolicesPretes(): boolean {
  return useContext(PolicesPretesContext);
}

/**
 * Style de police pour les textes dessinés par une bibliothèque (barre d'onglets…),
 * que l'application ne peut pas convertir elle-même.
 */
export function stylePolice(pretes: boolean, graisse: '400' | '500' | '600' | '700' | '800' = '400') {
  return pretes ? { fontFamily: policeSelonGraisse(graisse) } : { fontWeight: graisse };
}
