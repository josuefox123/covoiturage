/**
 * ==============================================================
 * Fichier : TexteZemy.ts
 *
 * Description :
 * Applique la police Figtree à tous les <Text> et <TextInput> de l'application,
 * sans modifier les écrans : jsx-runtime.js remplace ces deux composants par
 * ceux-ci au moment de l'affichage.
 *
 * Règles :
 * - la graisse demandée (fontWeight) choisit le fichier Figtree correspondant ;
 *   fontWeight est ensuite retiré, sinon Android épaissit une seconde fois ;
 * - un texte imbriqué sans graisse propre hérite de son parent : rien à faire ;
 * - une police choisie explicitement (chiffres en monospace, icônes…) et
 *   l'italique (pas de fichier Figtree italique) restent inchangés ;
 * - tant que les polices ne sont pas chargées, rien ne change.
 *
 * Ce fichier ne contient volontairement pas de JSX (il serait lui-même converti).
 *
 * Projet : Zemy
 * ==============================================================
 */
import { createElement, useContext } from 'react';
import { StyleSheet, Text, TextInput } from 'react-native';
import TextAncestorContext from './ancetreTexte';
import { PolicesPretesContext, policeSelonGraisse } from './polices';

/** Anciens noms de polices encore présents dans quelques écrans (jamais chargées jusqu'ici). */
const EQUIVALENTS: Record<string, string> = {
  'Inter-Regular': 'Figtree-Regular',
  'Inter-Medium': 'Figtree-Medium',
  'Inter-SemiBold': 'Figtree-SemiBold',
  'Inter-Bold': 'Figtree-Bold',
  Outfit_400Regular: 'Figtree-Regular',
  Outfit_700Bold: 'Figtree-Bold',
};

/** Style final avec la bonne police Figtree, ou null s'il faut laisser le style tel quel. */
function styleAvecPolice(style: any, imbrique: boolean): any | null {
  const aplati = StyleSheet.flatten(style) || {};
  const famille: string | undefined = aplati.fontFamily;
  if (famille) {
    const equivalent = famille.startsWith('Figtree-') ? famille : EQUIVALENTS[famille];
    if (!equivalent) return null; // police explicite (monospace, icônes…) : on n'y touche pas
    const { fontWeight, ...reste } = aplati;
    return { ...reste, fontFamily: equivalent };
  }
  if (aplati.fontStyle === 'italic') return null;
  if (imbrique && aplati.fontWeight == null) return null; // hérite de son parent
  const { fontWeight, ...reste } = aplati;
  return { ...reste, fontFamily: policeSelonGraisse(fontWeight) };
}

export function TexteZemy(props: any) {
  const pretes = useContext(PolicesPretesContext);
  const imbrique = useContext(TextAncestorContext);
  const style = pretes ? styleAvecPolice(props.style, imbrique) : null;
  return createElement(Text, style ? { ...props, style } : props);
}

export function ChampZemy(props: any) {
  const pretes = useContext(PolicesPretesContext);
  const style = pretes ? styleAvecPolice(props.style, false) : null;
  return createElement(TextInput, style ? { ...props, style } : props);
}

/** Composant à afficher à la place de `type` (Text → TexteZemy, TextInput → ChampZemy). */
export function composantAvecPolice(type: any): any {
  if (type === Text) return TexteZemy;
  if (type === TextInput) return ChampZemy;
  return type;
}
