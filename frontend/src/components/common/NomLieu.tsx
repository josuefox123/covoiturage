/**
 * ==============================================================
 * Fichier : NomLieu.tsx
 *
 * Description :
 * Affiche un lieu en titre et, s'il y en a une, sa précision en sous-titre
 * juste en dessous (plus petite, grisée) :
 *
 *     Calavi kpota
 *     Carrefour
 *
 * Remplace l'affichage brut « Calavi kpota|||Carrefour ».
 *
 * Projet : Zemy
 * ==============================================================
 */
import React from 'react';
import { StyleProp, StyleSheet, Text, TextStyle, View, ViewStyle } from 'react-native';
import { decouperLieu } from '../../utils/lieu';

interface Props {
  valeur?: string | null;
  /** Seulement le nom avant la première virgule */
  court?: boolean;
  /** Texte si le lieu est vide */
  defaut?: string;
  /** Style du titre (taille, graisse, couleur de l'écran) */
  style?: StyleProp<TextStyle>;
  /** Style du sous-titre (précision) */
  stylePrecision?: StyleProp<TextStyle>;
  styleConteneur?: StyleProp<ViewStyle>;
  /** Lignes max du titre (1 par défaut) */
  lignes?: number;
  /** Masquer la précision (place très réduite) */
  sansPrecision?: boolean;
  /** Alignement du texte (ex. 'right' pour la colonne d'arrivée) */
  aligne?: 'left' | 'right' | 'center';
}

export default function NomLieu({
  valeur, court, defaut = '', style, stylePrecision, styleConteneur, lignes = 1, sansPrecision, aligne,
}: Props) {
  const { lieu, precision } = decouperLieu(valeur);
  const nom = (court ? lieu.split(',')[0].trim() : lieu) || defaut;
  const alignement = aligne ? { textAlign: aligne } : null;

  return (
    <View style={[styles.conteneur, styleConteneur]}>
      {/* Le style d'écran peut contenir « flex: 1 » (prévu pour une ligne) : en colonne, le titre garde sa hauteur */}
      <Text style={[style, styles.titre, alignement]} numberOfLines={lignes}>{nom}</Text>
      {!sansPrecision && !!precision && (
        <Text style={[styles.precision, stylePrecision, alignement]} numberOfLines={1}>
          {precision}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  conteneur: { minWidth: 0, flexShrink: 1 },
  titre: { flexGrow: 0, flexBasis: 'auto' },
  precision: { fontSize: 12, lineHeight: 16, color: '#64748B', fontWeight: '500', marginTop: 1 },
});
