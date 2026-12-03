/**
 * ==============================================================
 * Fichier : PageConditions.tsx
 *
 * Description :
 * Page « Confidentialité et conditions », sur le modèle de l'écran que
 * Google présente à la création d'un compte Gmail :
 * - l'essentiel des deux documents, avec un lien vers le texte complet ;
 * - deux cases à cocher (CGU, traitement des données) ;
 * - en bas, « Refuser » et un bouton qui affiche « Plus » tant que la page
 *   n'a pas été lue jusqu'en bas, puis « J'accepte ».
 * Un trait jaune au-dessus des boutons montre l'avancement de la lecture.
 *
 * Utilisée à l'inscription (le compte est créé au clic sur « J'accepte »)
 * et à la connexion d'un compte qui n'a pas encore signé la version en vigueur.
 *
 * Projet : Zemy
 * ==============================================================
 */
import React, { forwardRef, useCallback, useImperativeHandle, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  LayoutChangeEvent,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { theme } from '../../theme';
import { CGU, CONFIDENTIALITE, DOCUMENTS_LEGAUX, DocumentId } from './documents';
import VueDocument from './VueDocument';

export type ModeConditions = 'inscription' | 'connexion' | 'mise_a_jour';

interface Props {
  mode: ModeConditions;
  /** Appelé au clic sur « J'accepte », une fois les deux cases cochées. */
  onAccepter: () => void;
  /** « Refuser » (inscription : retour au formulaire ; compte existant : déconnexion). */
  onRefuser: () => void;
  /** Enregistrement en cours : le bouton affiche un indicateur et ne répond plus. */
  envoi?: boolean;
}

const MARGE_FIN = 32;

/** Pour le bouton retour d'Android : ferme d'abord la lecture d'un document. */
export interface PageConditionsRef {
  /** Ferme le texte complet s'il est ouvert ; renvoie vrai si c'était le cas. */
  retour: () => boolean;
}

const PageConditions = forwardRef<PageConditionsRef, Props>(function PageConditions(
  { mode, onAccepter, onRefuser, envoi = false },
  ref
) {
  const insets = useSafeAreaInsets();
  const defilement = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [lecture, setLecture] = useState<DocumentId | null>(null);
  const [caseCgu, setCaseCgu] = useState(false);
  const [caseDonnees, setCaseDonnees] = useState(false);
  const [progression, setProgression] = useState(0);
  const [enBas, setEnBas] = useState(false);
  const [hauteurVue, setHauteurVue] = useState(0);
  const [hauteurContenu, setHauteurContenu] = useState(0);
  const [positionY, setPositionY] = useState(0);

  const majLecture = useCallback((y: number, vue: number, contenu: number) => {
    if (!vue || !contenu) return;
    const max = Math.max(contenu - vue, 0);
    setProgression(max === 0 ? 1 : Math.min(1, Math.max(0, y / max)));
    // Une fois le bas atteint, le bouton reste « J'accepte »
    if (y + vue >= contenu - MARGE_FIN) setEnBas(true);
  }, []);

  const auDefilement = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, layoutMeasurement, contentSize } = e.nativeEvent;
    setPositionY(contentOffset.y);
    majLecture(contentOffset.y, layoutMeasurement.height, contentSize.height);
  };

  const auLayout = (e: LayoutChangeEvent) => {
    const h = e.nativeEvent.layout.height;
    setHauteurVue(h);
    majLecture(positionY, h, hauteurContenu);
  };

  const auContenu = (_: number, h: number) => {
    setHauteurContenu(h);
    majLecture(positionY, hauteurVue, h);
  };

  const plus = () => {
    defilement.current?.scrollTo({ y: positionY + Math.max(hauteurVue * 0.8, 200), animated: true });
  };

  useImperativeHandle(ref, () => ({
    retour: () => {
      if (!lecture) return false;
      setLecture(null);
      return true;
    },
  }), [lecture]);

  const casesCochees = caseCgu && caseDonnees;
  const peutAccepter = enBas && casesCochees && !envoi;
  const nouvelleVersion = mode === 'mise_a_jour';

  // Le texte complet s'ouvre par-dessus la page, qui garde sa position et les cases cochées.
  const lecteur = lecture ? (
      <View style={[StyleSheet.absoluteFill, styles.ecran, { paddingTop: insets.top }]}>
        <View style={styles.barreLecture}>
          <Pressable
            onPress={() => setLecture(null)}
            style={styles.boutonRetour}
            accessibilityRole="button"
            accessibilityLabel="Revenir à l'écran d'acceptation"
            hitSlop={8}
          >
            <Ionicons name="arrow-back" size={22} color={theme.colors.ink} />
            <Text style={styles.texteRetour}>Retour</Text>
          </Pressable>
        </View>
        <VueDocument document={DOCUMENTS_LEGAUX[lecture]} margeBas={insets.bottom} style={styles.flex} />
      </View>
  ) : null;

  return (
    <View style={styles.ecran}>
      <ScrollView
        ref={defilement}
        style={styles.flex}
        contentContainerStyle={[styles.contenu, { paddingTop: insets.top + 20 }]}
        onScroll={auDefilement}
        scrollEventThrottle={32}
        onLayout={auLayout}
        onContentSizeChange={auContenu}
        showsVerticalScrollIndicator
      >
        <Image
          source={require('../../../assets/images/logozemy.png')}
          style={styles.logo}
          resizeMode="contain"
          accessibilityLabel="Zemy"
        />

        <Text style={styles.titre} accessibilityRole="header">
          {nouvelleVersion ? 'Nos conditions évoluent' : 'Confidentialité et conditions'}
        </Text>
        <Text style={styles.chapo}>
          {nouvelleVersion
            ? `Nos conditions générales d'utilisation et notre politique de confidentialité ont été mises à jour le ${CGU.dateEffet}. Lisez l'essentiel ci-dessous, puis acceptez-les pour continuer à utiliser Zemy.`
            : mode === 'inscription'
              ? "Pour créer votre compte Zemy, vous devez accepter nos conditions générales d'utilisation et notre politique de confidentialité. Voici l'essentiel."
              : "Pour continuer à utiliser Zemy, vous devez accepter nos conditions générales d'utilisation et notre politique de confidentialité. Voici l'essentiel."}
        </Text>

        <Text style={styles.titreSection} accessibilityRole="header">Les règles du service</Text>
        {CGU.essentiel.map((point, i) => (
          <Text key={i} style={styles.paragraphe}>{point}</Text>
        ))}
        <LienDocument titre="Lire les conditions générales d'utilisation" onPress={() => setLecture('cgu')} />

        <Text style={styles.titreSection} accessibilityRole="header">Ce que nous faisons de vos données</Text>
        {CONFIDENTIALITE.essentiel.map((point, i) => (
          <Text key={i} style={styles.paragraphe}>{point}</Text>
        ))}
        <LienDocument titre="Lire la politique de confidentialité" onPress={() => setLecture('confidentialite')} />

        <View style={styles.separateur} />

        <CaseAccord
          coche={caseCgu}
          onPress={() => setCaseCgu(!caseCgu)}
          texte="J'accepte les conditions générales d'utilisation de Zemy."
        />
        <CaseAccord
          coche={caseDonnees}
          onPress={() => setCaseDonnees(!caseDonnees)}
          texte="J'accepte que mes données soient traitées comme décrit ci-dessus et dans la politique de confidentialité."
        />

        <Text style={styles.signature}>
          En appuyant sur « J'accepte », vous signez électroniquement ces documents. Zemy enregistre la date et l'heure de votre accord.
        </Text>
        {enBas && !casesCochees && (
          <Text style={styles.rappel} accessibilityLiveRegion="polite">
            Cochez les deux cases pour continuer.
          </Text>
        )}
      </ScrollView>

      <View style={[styles.barre, { paddingBottom: insets.bottom + 12 }]}>
        <View style={styles.piste} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <View style={[styles.avancement, { width: `${Math.round(progression * 100)}%` }]} />
        </View>
        <View style={styles.ligneBoutons}>
          <Pressable
            onPress={onRefuser}
            disabled={envoi}
            style={({ pressed }) => [styles.boutonTexte, pressed && styles.presse]}
            accessibilityRole="button"
            hitSlop={6}
          >
            <Text style={styles.texteRefuser}>{mode === 'inscription' ? 'Retour' : 'Refuser'}</Text>
          </Pressable>

          {enBas ? (
            <Pressable
              onPress={onAccepter}
              disabled={!peutAccepter}
              style={({ pressed }) => [styles.pilule, !peutAccepter && styles.piluleInactive, pressed && styles.presse]}
              accessibilityRole="button"
              accessibilityState={{ disabled: !peutAccepter, busy: envoi }}
              accessibilityHint={casesCochees ? undefined : 'Cochez les deux cases pour continuer'}
            >
              {envoi ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.textePilule}>J'accepte</Text>
              )}
            </Pressable>
          ) : (
            <Pressable
              onPress={plus}
              style={({ pressed }) => [styles.pilule, pressed && styles.presse]}
              accessibilityRole="button"
              accessibilityLabel="Plus : faire défiler la suite"
            >
              <Text style={styles.textePilule}>Plus</Text>
              <Ionicons name="arrow-down" size={18} color="#FFFFFF" style={styles.iconePlus} />
            </Pressable>
          )}
        </View>
      </View>
      {lecteur}
    </View>
  );
});

export default PageConditions;

function LienDocument({ titre, onPress }: { titre: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.lien, pressed && styles.presse]}
      accessibilityRole="link"
      hitSlop={4}
    >
      <Text style={styles.texteLien}>{titre}</Text>
    </Pressable>
  );
}

function CaseAccord({ coche, onPress, texte }: { coche: boolean; onPress: () => void; texte: string }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.ligneCase, pressed && styles.presse]}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: coche }}
    >
      <View style={[styles.case, coche && styles.caseCochee]}>
        {coche && <Ionicons name="checkmark" size={18} color="#FFFFFF" />}
      </View>
      <Text style={styles.texteCase}>{texte}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  ecran: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  contenu: {
    paddingHorizontal: 24,
    paddingBottom: 28,
  },
  logo: {
    width: 83,
    height: 30,
    marginBottom: 28,
  },
  titre: {
    fontSize: 28,
    lineHeight: 35,
    fontWeight: '800',
    color: theme.colors.ink,
  },
  chapo: {
    marginTop: 12,
    fontSize: 16,
    lineHeight: 24,
    color: theme.colors.textLight,
  },
  titreSection: {
    marginTop: 32,
    marginBottom: 10,
    fontSize: 17,
    lineHeight: 23,
    fontWeight: '700',
    color: theme.colors.ink,
  },
  paragraphe: {
    fontSize: 15,
    lineHeight: 23,
    color: '#334155',
    marginBottom: 10,
  },
  lien: {
    alignSelf: 'flex-start',
    paddingVertical: 6,
  },
  texteLien: {
    fontSize: 15,
    fontWeight: '700',
    color: theme.colors.primary,
  },
  separateur: {
    height: 1,
    backgroundColor: theme.colors.border,
    marginTop: 28,
    marginBottom: 20,
  },
  ligneCase: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 10,
  },
  case: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: theme.colors.textLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
    marginRight: 14,
  },
  caseCochee: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primary,
  },
  texteCase: {
    flex: 1,
    fontSize: 15,
    lineHeight: 22,
    color: theme.colors.text,
  },
  signature: {
    marginTop: 14,
    fontSize: 13,
    lineHeight: 19,
    color: theme.colors.textMuted,
  },
  rappel: {
    marginTop: 10,
    fontSize: 14,
    fontWeight: '600',
    color: theme.colors.warningDark,
  },
  barre: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 24,
  },
  piste: {
    height: 3,
    marginHorizontal: -24,
    backgroundColor: theme.colors.border,
  },
  avancement: {
    height: 3,
    backgroundColor: theme.colors.accent,
  },
  ligneBoutons: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 12,
  },
  boutonTexte: {
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: 8,
    marginLeft: -8,
  },
  texteRefuser: {
    fontSize: 16,
    fontWeight: '700',
    color: theme.colors.primary,
  },
  pilule: {
    minWidth: 132,
    height: 48,
    paddingHorizontal: 26,
    borderRadius: 24,
    backgroundColor: theme.colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  piluleInactive: {
    backgroundColor: '#A9C1F5',
  },
  textePilule: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  iconePlus: {
    marginLeft: 6,
  },
  presse: {
    opacity: 0.8,
  },
  barreLecture: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
    backgroundColor: '#FFFFFF',
  },
  boutonRetour: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingRight: 8,
  },
  texteRetour: {
    marginLeft: 6,
    fontSize: 15,
    fontWeight: '600',
    color: theme.colors.ink,
  },
});
