/**
 * ==============================================================
 * Fichier : VueDocument.tsx
 *
 * Description :
 * Affichage d'un document légal (CGU ou politique de confidentialité) :
 * titre, date d'entrée en vigueur, encadré « L'essentiel », puis le texte
 * complet section par section. Utilisé par l'écran /legal/[document] et
 * par l'écran d'acceptation.
 *
 * Projet : Zemy
 * ==============================================================
 */
import React from 'react';
import { ScrollView, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { theme } from '../../theme';
import { Bloc, DocumentLegal, EDITEUR, Element } from './documents';

interface Props {
  document: DocumentLegal;
  /** Marge basse supplémentaire (ex. pour laisser la place à un bouton fixe). */
  margeBas?: number;
  style?: ViewStyle;
}

/** Élément de liste : texte simple, ou intitulé en gras (« Âge minimum : … ») avec une sous-liste éventuelle. */
function ElementListe({ element, niveau = 0 }: { element: Element; niveau?: number }) {
  const simple = typeof element === 'string';
  return (
    <View style={[styles.elementListe, niveau > 0 && styles.elementSousListe]}>
      <View style={[styles.puce, niveau > 0 && styles.puceCreuse]} />
      <View style={styles.flex}>
        <Text style={styles.texteListe}>
          {simple ? (
            element
          ) : (
            <>
              <Text style={styles.gras}>{element.gras}{element.texte || element.sous ? ' : ' : ''}</Text>
              {element.texte}
            </>
          )}
        </Text>
        {!simple && element.sous?.map((sous, i) => <ElementListe key={i} element={sous} niveau={niveau + 1} />)}
      </View>
    </View>
  );
}

function BlocTexte({ bloc }: { bloc: Bloc }) {
  if (typeof bloc === 'string') {
    return <Text style={styles.paragraphe}>{bloc}</Text>;
  }
  if ('sousTitre' in bloc) {
    return <Text style={styles.sousTitre} accessibilityRole="header">{bloc.sousTitre}</Text>;
  }
  if ('liste' in bloc) {
    return (
      <View style={styles.liste}>
        {bloc.liste.map((element, i) => (
          <ElementListe key={i} element={element} />
        ))}
      </View>
    );
  }
  return (
    <View style={styles.encadre}>
      <Ionicons name="shield-checkmark" size={18} color={theme.colors.ink} />
      <Text style={styles.texteEncadre}>{bloc.encadre}</Text>
    </View>
  );
}

export default function VueDocument({ document, margeBas = 0, style }: Props) {
  return (
    <ScrollView
      style={style}
      contentContainerStyle={[styles.contenu, { paddingBottom: 40 + margeBas }]}
      showsVerticalScrollIndicator
    >
      <Text style={styles.titre} accessibilityRole="header">{document.titre}</Text>
      <Text style={styles.date}>En vigueur depuis le {document.dateEffet}</Text>

      <View style={styles.essentiel}>
        <Text style={styles.titreEssentiel}>L'essentiel</Text>
        {document.essentiel.map((point, i) => (
          <View key={i} style={styles.pointEssentiel}>
            <Ionicons name="checkmark-circle" size={18} color={theme.colors.primary} style={styles.iconePoint} />
            <Text style={styles.textePoint}>{point}</Text>
          </View>
        ))}
      </View>

      {document.sections.map((section) => (
        <View key={section.titre} style={styles.section}>
          <Text style={styles.titreSection} accessibilityRole="header">{section.titre}</Text>
          {section.blocs.map((bloc, i) => (
            <BlocTexte key={i} bloc={bloc} />
          ))}
        </View>
      ))}

      <Text style={styles.pied}>
        Une question sur ce document ? Écrivez-nous depuis Profil &gt; Nous contacter, ou à {EDITEUR.email}.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  gras: {
    fontWeight: '700',
    color: theme.colors.ink,
  },
  sousTitre: {
    fontSize: 15,
    lineHeight: 21,
    fontWeight: '700',
    color: theme.colors.primary,
    marginTop: 4,
    marginBottom: 8,
  },
  elementSousListe: {
    marginTop: 8,
    marginBottom: 0,
  },
  puceCreuse: {
    backgroundColor: 'transparent',
    borderWidth: 1.5,
    borderColor: theme.colors.primary,
  },
  contenu: {
    paddingHorizontal: 20,
    paddingTop: 20,
  },
  titre: {
    fontSize: 24,
    lineHeight: 30,
    fontWeight: '800',
    color: theme.colors.ink,
  },
  date: {
    marginTop: 6,
    fontSize: 13,
    fontWeight: '500',
    color: theme.colors.textMuted,
  },
  essentiel: {
    marginTop: 20,
    padding: 16,
    borderRadius: 16,
    backgroundColor: '#EEF4FF',
    borderLeftWidth: 4,
    borderLeftColor: theme.colors.primary,
  },
  titreEssentiel: {
    fontSize: 15,
    fontWeight: '800',
    color: theme.colors.ink,
    marginBottom: 10,
  },
  pointEssentiel: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  iconePoint: {
    marginTop: 1,
    marginRight: 8,
  },
  textePoint: {
    flex: 1,
    fontSize: 14,
    lineHeight: 20,
    color: theme.colors.text,
  },
  section: {
    marginTop: 24,
  },
  titreSection: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '700',
    color: theme.colors.ink,
    marginBottom: 8,
  },
  paragraphe: {
    fontSize: 15,
    lineHeight: 23,
    color: '#334155',
    marginBottom: 10,
  },
  liste: {
    marginBottom: 10,
  },
  elementListe: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  puce: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: theme.colors.primary,
    marginTop: 9,
    marginRight: 10,
  },
  texteListe: {
    flex: 1,
    fontSize: 15,
    lineHeight: 23,
    color: '#334155',
  },
  encadre: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 14,
    backgroundColor: theme.colors.accentLight,
    marginBottom: 10,
  },
  texteEncadre: {
    flex: 1,
    marginLeft: 10,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '700',
    color: theme.colors.ink,
  },
  pied: {
    marginTop: 28,
    fontSize: 13,
    lineHeight: 19,
    color: theme.colors.textMuted,
  },
});
