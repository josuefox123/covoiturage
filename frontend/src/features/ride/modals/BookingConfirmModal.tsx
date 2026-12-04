/**
 * ==============================================================
 * Fichier : BookingConfirmModal.tsx
 *
 * Description :
 * Réservation d'une place, par étapes comme la publication d'un trajet :
 *   Places     : combien de places
 *   Passagers  : qui voyage avec vous (seulement à partir de 2 places)
 *   Lieux      : lieu précis de montée ou de descente (facultatif)
 *   Confirmer  : récapitulatif, prix et ce qui se passe ensuite
 * Le total reste visible en bas à chaque étape. Ce qui est envoyé
 * (onConfirm) est inchangé.
 *
 * Projet : Zemy
 * ==============================================================
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator, Keyboard, LayoutAnimation, Modal, Platform, ScrollView, StyleSheet,
  Text, TextInput, TouchableOpacity, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Ride } from '../../../../src/types';
import { theme } from '../../../../src/styles/theme';
import { formatPrice } from '../../../utils/money';
import { formaterDepart } from '../../../utils/dates';
import NomLieu from '@/src/components/common/NomLieu';
import { StepIndicator } from '@/src/components/publish/StepIndicator';
import ChampsAccompagnants, { accompagnantComplet } from '../composants/ChampsAccompagnants';
import type { Accompagnant } from '../../../types/booking';

interface PricingBreakdown {
  driver_price?: number;
  commission?: number;
  total_to_pay?: number;
}

interface BookingConfirmModalProps {
  visible: boolean;
  ride: Ride;
  departure?: string;
  destination?: string;
  bookingLoading: boolean;
  pricePerSeat?: number;
  /** Conservé pour compatibilité (le détail n'est plus affiché) */
  pricingBreakdown?: PricingBreakdown;
  /** Heure de passage du conducteur au point de montée du passager (« 08:30 ») */
  heureMontee?: string | null;
  onClose: () => void;
  onConfirm: (
    seats: number,
    customPrice?: number,
    message?: string,
    pickupLocation?: string,
    pickupSurcharge?: number,
    dropoffLocation?: string,
    dropoffSurcharge?: number,
    accompagnants?: Accompagnant[]
  ) => void;
}

type IdEtape = 'places' | 'passagers' | 'lieux' | 'recap';

const LIBELLES: Record<IdEtape, string> = {
  places: 'Places',
  passagers: 'Passagers',
  lieux: 'Lieux',
  recap: 'Confirmer',
};

/** Supplément accepté par le serveur pour un lieu précis */
const SUPPLEMENT_MAX = 20000;

interface OptionLieu {
  actif: boolean;
  lieu: string;
  supplement: string;
}
const OPTION_VIDE: OptionLieu = { actif: false, lieu: '', supplement: '' };

const montantSupplement = (o: OptionLieu) =>
  o.actif ? Math.max(0, parseInt(o.supplement.replace(/\D/g, ''), 10) || 0) : 0;

const erreurOption = (o: OptionLieu): string | null => {
  if (!o.actif) return null;
  if (!o.lieu.trim()) return 'Indiquez le lieu.';
  if (montantSupplement(o) > SUPPLEMENT_MAX) return `Le supplément est limité à ${formatPrice(SUPPLEMENT_MAX)}.`;
  return null;
};

export function BookingConfirmModal({
  visible,
  ride,
  departure,
  destination,
  bookingLoading,
  pricePerSeat,
  heureMontee,
  onClose,
  onConfirm,
}: BookingConfirmModalProps) {
  const insets = useSafeAreaInsets();
  const [etape, setEtape] = useState<IdEtape>('places');
  const [maxAtteint, setMaxAtteint] = useState(0);
  const [places, setPlaces] = useState(1);
  const [accompagnants, setAccompagnants] = useState<Accompagnant[]>([]);
  const [erreursPassagers, setErreursPassagers] = useState(false);
  const [montee, setMontee] = useState<OptionLieu>(OPTION_VIDE);
  const [descente, setDescente] = useState<OptionLieu>(OPTION_VIDE);
  const [erreursLieux, setErreursLieux] = useState(false);
  const [levee, setLevee] = useState(0);

  const racineRef = useRef<React.ComponentRef<typeof View>>(null);
  const contenuRef = useRef<React.ComponentRef<typeof View>>(null);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  const prixPlace = pricePerSeat ?? ride?.price_per_seat ?? 0;
  const placesLibres = Math.max(0, ride?.seats_available ?? 0);
  const supMontee = montantSupplement(montee);
  const supDescente = montantSupplement(descente);
  const total = prixPlace * places + supMontee + supDescente;

  const departureText = departure || ride?.departure_location || 'Départ';
  const destinationText = destination || ride?.arrival_location || 'Destination';
  const quand = formaterDepart(ride?.departure_date, heureMontee || ride?.departure_time);
  const conducteur = ride?.driver_details?.full_name;

  const plusieurs = places > 1;
  const etapes = useMemo<IdEtape[]>(
    () => (plusieurs ? ['places', 'passagers', 'lieux', 'recap'] : ['places', 'lieux', 'recap']),
    [plusieurs],
  );
  const index = Math.max(0, etapes.indexOf(etape));
  const passagersOk = accompagnants.every(accompagnantComplet);
  const lieuxOk = !erreurOption(montee) && !erreurOption(descente);

  // Tout repart de zéro à chaque ouverture
  useEffect(() => {
    if (!visible) {
      setEtape('places');
      setMaxAtteint(0);
      setPlaces(1);
      setAccompagnants([]);
      setErreursPassagers(false);
      setMontee(OPTION_VIDE);
      setDescente(OPTION_VIDE);
      setErreursLieux(false);
      setLevee(0);
    }
  }, [visible]);

  // Une ligne « passager » par place en plus de la sienne ; on garde ce qui est déjà saisi
  useEffect(() => {
    const voulu = Math.max(0, places - 1);
    setAccompagnants((prev) => {
      if (prev.length === voulu) return prev;
      if (prev.length > voulu) return prev.slice(0, voulu);
      return [...prev, ...Array.from({ length: voulu - prev.length }, () => ({ nom: '', enfant: false }))];
    });
  }, [places]);

  useEffect(() => {
    if (placesLibres > 0 && places > placesLibres) setPlaces(placesLibres);
  }, [placesLibres, places]);

  // L'étape « Passagers » apparaît ou disparaît : on ne saute pas une étape pas encore vue
  useEffect(() => {
    setMaxAtteint((m) => Math.min(m, Math.max(0, etapes.indexOf(etape))));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [etapes]);

  // Clavier : le bas de l'écran remonte au-dessus du clavier et le champ touché reste visible
  // (Android bord à bord : l'écran n'est pas réduit tout seul)
  useEffect(() => {
    if (!visible) return;
    const defilerVersChamp = () => {
      try {
        const champ: any = (TextInput as any).State?.currentlyFocusedInput?.();
        if (!champ?.measureLayout || !contenuRef.current) return;
        champ.measureLayout(contenuRef.current, (_x: number, y: number) => {
          scrollRef.current?.scrollTo({ y: Math.max(0, y - 140), animated: true });
        }, () => {});
      } catch {
        // Pas de mesure possible : on laisse la liste où elle est
      }
    };
    const montrer = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', (e) => {
      const hautClavier = e.endCoordinates?.screenY;
      const appliquer = (valeur: number) => {
        if (Platform.OS === 'ios' && e.duration) {
          LayoutAnimation.configureNext({ duration: e.duration, update: { type: LayoutAnimation.Types.keyboard } });
        }
        setLevee(Math.max(0, Math.round(valeur)));
        setTimeout(defilerVersChamp, 120);
      };
      const vue = racineRef.current;
      if (vue && typeof hautClavier === 'number' && hautClavier > 0) {
        vue.measureInWindow((_x, y, _l, hauteur) => {
          if (Number.isFinite(y) && Number.isFinite(hauteur) && hauteur > 0) appliquer(y + hauteur - hautClavier);
          else appliquer(e.endCoordinates?.height || 0);
        });
      } else {
        appliquer(e.endCoordinates?.height || 0);
      }
    });
    const cacher = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', (e) => {
      if (Platform.OS === 'ios' && e?.duration) {
        LayoutAnimation.configureNext({ duration: e.duration, update: { type: LayoutAnimation.Types.keyboard } });
      }
      setLevee(0);
    });
    return () => {
      montrer.remove();
      cacher.remove();
    };
  }, [visible]);

  // ─── Navigation entre les étapes ─────────────────────────────────────────
  const allerA = (id: IdEtape) => {
    Keyboard.dismiss();
    setEtape(id);
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  };

  /** L'étape affichée est-elle complète ? Sinon, on montre ce qui manque. */
  const valider = (id: IdEtape) => {
    if (id === 'places') return placesLibres > 0;
    if (id === 'passagers' && !passagersOk) { setErreursPassagers(true); return false; }
    if (id === 'lieux' && !lieuxOk) { setErreursLieux(true); return false; }
    return true;
  };

  const envoyer = () => {
    if (bookingLoading || placesLibres <= 0) return;
    if (!passagersOk) { setErreursPassagers(true); allerA('passagers'); return; }
    if (!lieuxOk) { setErreursLieux(true); allerA('lieux'); return; }
    onConfirm(
      places,
      undefined,
      undefined,
      montee.actif && montee.lieu.trim() ? montee.lieu.trim() : undefined,
      supMontee > 0 ? supMontee : undefined,
      descente.actif && descente.lieu.trim() ? descente.lieu.trim() : undefined,
      supDescente > 0 ? supDescente : undefined,
      accompagnants.length
        ? accompagnants.map((a) => ({ nom: a.nom.trim().replace(/\s+/g, ' '), enfant: a.enfant }))
        : undefined,
    );
  };

  const suivant = () => {
    if (etape === 'recap') { envoyer(); return; }
    if (!valider(etape)) return;
    setMaxAtteint((m) => Math.max(m, index + 1));
    allerA(etapes[index + 1]);
  };

  const precedent = () => {
    if (index > 0) allerA(etapes[index - 1]);
    else onClose();
  };

  const sauterA = (cible: number) => {
    if (cible > index && !valider(etape)) return;
    allerA(etapes[cible]);
  };

  // ─── Étapes ──────────────────────────────────────────────────────────────
  const etapePlaces = (
    <>
      <Text style={styles.titreEtape}>Combien de places ?</Text>
      <Text style={styles.aideEtape}>Comptez-vous, avec les personnes qui voyagent avec vous.</Text>

      <View style={styles.compteur}>
        <TouchableOpacity
          style={[styles.compteurBouton, places <= 1 && styles.compteurBoutonInactif]}
          onPress={() => setPlaces((p) => Math.max(1, p - 1))}
          disabled={places <= 1}
          accessibilityRole="button"
          accessibilityLabel="Une place de moins"
        >
          <Ionicons name="remove" size={26} color={places <= 1 ? theme.colors.gray : theme.colors.primary} />
        </TouchableOpacity>
        <View style={styles.compteurCentre}>
          <Text style={styles.compteurValeur} accessibilityLiveRegion="polite">{places}</Text>
          <Text style={styles.compteurUnite}>place{plusieurs ? 's' : ''}</Text>
        </View>
        <TouchableOpacity
          style={[styles.compteurBouton, places >= placesLibres && styles.compteurBoutonInactif]}
          onPress={() => setPlaces((p) => Math.min(placesLibres || 1, p + 1))}
          disabled={places >= placesLibres}
          accessibilityRole="button"
          accessibilityLabel="Une place de plus"
        >
          <Ionicons name="add" size={26} color={places >= placesLibres ? theme.colors.gray : theme.colors.primary} />
        </TouchableOpacity>
      </View>

      <View style={styles.infos}>
        <View style={styles.info}>
          <Ionicons name="pricetag-outline" size={17} color={theme.colors.textLight} />
          <Text style={styles.infoTexte}>{formatPrice(prixPlace)} par place</Text>
        </View>
        <View style={styles.info}>
          <Ionicons name="people-outline" size={17} color={placesLibres > 0 ? theme.colors.textLight : theme.colors.error} />
          <Text style={[styles.infoTexte, placesLibres <= 0 && { color: theme.colors.error }]}>
            {placesLibres > 0
              ? `${placesLibres} place${placesLibres > 1 ? 's' : ''} libre${placesLibres > 1 ? 's' : ''} sur ce trajet`
              : 'Ce trajet est complet.'}
          </Text>
        </View>
        {plusieurs && (
          <View style={styles.info}>
            <Ionicons name="person-add-outline" size={17} color={theme.colors.textLight} />
            <Text style={styles.infoTexte}>
              À l'étape suivante, vous indiquerez le nom de {places === 2 ? 'la personne' : 'chaque personne'} qui voyage avec vous.
            </Text>
          </View>
        )}
      </View>
    </>
  );

  const etapePassagers = (
    <>
      <Text style={styles.titreEtape}>Qui voyage avec vous ?</Text>
      <Text style={styles.aideEtape}>
        Le nom et prénom de chaque personne, pour que le conducteur sache qui monte. Aucune pièce d'identité n'est demandée.
      </Text>
      <ChampsAccompagnants
        valeurs={accompagnants}
        onChange={setAccompagnants}
        montrerErreurs={erreursPassagers}
        sansEntete
      />
    </>
  );

  const carteLieu = (
    type: 'montee' | 'descente',
    option: OptionLieu,
    changer: (o: OptionLieu) => void,
  ) => {
    const estMontee = type === 'montee';
    const erreur = erreursLieux ? erreurOption(option) : null;
    return (
      <View style={[styles.carteLieu, option.actif && styles.carteLieuActive]}>
        <View style={styles.carteLieuHaut}>
          <View style={[styles.pastilleLieu, { backgroundColor: estMontee ? theme.colors.successLight : theme.colors.errorLight }]}>
            <Ionicons
              name={estMontee ? 'radio-button-on' : 'flag'}
              size={15}
              color={estMontee ? theme.colors.secondaryDark : theme.colors.error}
            />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.carteLieuTitre}>{estMontee ? 'Montée' : 'Descente'}</Text>
            <NomLieu valeur={estMontee ? departureText : destinationText} style={styles.carteLieuNom} lignes={2} />
          </View>
        </View>

        {!option.actif ? (
          <TouchableOpacity
            style={styles.lienLieu}
            onPress={() => changer({ ...option, actif: true })}
            accessibilityRole="button"
          >
            <Ionicons name="add-circle-outline" size={18} color={theme.colors.primary} />
            <Text style={styles.lienLieuTexte}>
              {estMontee ? 'Être pris à un endroit précis' : 'Être déposé à un endroit précis'}
            </Text>
          </TouchableOpacity>
        ) : (
          <View style={styles.champsLieu}>
            <Text style={styles.libelleChamp}>{estMontee ? 'Où le conducteur vous prend-il ?' : 'Où le conducteur vous dépose-t-il ?'}</Text>
            <View style={[styles.champ, erreur === 'Indiquez le lieu.' && styles.champErreur]}>
              <Ionicons name={estMontee ? 'navigate-outline' : 'flag-outline'} size={18} color={theme.colors.textLight} />
              <TextInput
                style={styles.saisie}
                placeholder={estMontee ? 'Ex. Marché Dantokpa, devant la pharmacie' : "Ex. Université d'Abomey-Calavi, portail 2"}
                placeholderTextColor={theme.colors.textMuted}
                value={option.lieu}
                onChangeText={(lieu) => changer({ ...option, lieu })}
                maxLength={120}
                accessibilityLabel={estMontee ? 'Lieu précis de montée' : 'Lieu précis de descente'}
              />
            </View>
            <Text style={styles.libelleChamp}>Supplément proposé au conducteur (facultatif)</Text>
            <View style={[styles.champ, !!erreur && erreur !== 'Indiquez le lieu.' && styles.champErreur]}>
              <Ionicons name="add-circle-outline" size={18} color={theme.colors.textLight} />
              <TextInput
                style={styles.saisie}
                keyboardType="number-pad"
                placeholder="Ex. 500"
                placeholderTextColor={theme.colors.textMuted}
                value={option.supplement}
                onChangeText={(t) => changer({ ...option, supplement: t.replace(/\D/g, '') })}
                maxLength={6}
                accessibilityLabel={estMontee ? 'Supplément pour la montée' : 'Supplément pour la descente'}
              />
              <Text style={styles.devise}>FCFA</Text>
            </View>
            {erreur ? <Text style={styles.erreur}>{erreur}</Text> : null}
            <TouchableOpacity
              style={styles.retirer}
              onPress={() => changer(OPTION_VIDE)}
              accessibilityRole="button"
            >
              <Text style={styles.retirerTexte}>Retirer ce lieu précis</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    );
  };

  const etapeLieux = (
    <>
      <Text style={styles.titreEtape}>Où vous prendre et vous déposer ?</Text>
      <Text style={styles.aideEtape}>
        Facultatif. Sans précision, le conducteur vous prend et vous dépose aux lieux ci-dessous.
      </Text>
      {carteLieu('montee', montee, setMontee)}
      {carteLieu('descente', descente, setDescente)}
      {(montee.actif || descente.actif) && (
        <Text style={styles.noteSupplement}>
          Le supplément s'ajoute une seule fois au total et revient entièrement au conducteur.
        </Text>
      )}
    </>
  );

  const titreSection = (titre: string, cible: IdEtape) => (
    <View style={styles.sectionTitreLigne}>
      <Text style={styles.sectionTitre}>{titre}</Text>
      <TouchableOpacity onPress={() => allerA(cible)} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Modifier : ${titre}`}>
        <Text style={styles.modifier}>Modifier</Text>
      </TouchableOpacity>
    </View>
  );

  const ligneMontant = (libelle: string, valeur: number, fort = false) => (
    <View style={styles.ligneMontant}>
      <Text style={[styles.ligneMontantLibelle, fort && styles.ligneMontantFort]}>{libelle}</Text>
      <Text style={[styles.ligneMontantValeur, fort && styles.ligneMontantFort]}>{formatPrice(valeur)}</Text>
    </View>
  );

  const etapeRecap = (
    <>
      <Text style={styles.titreEtape}>Vérifiez votre demande</Text>
      <Text style={styles.aideEtape}>Vous ne payez rien maintenant.</Text>

      <View style={styles.carte}>
        {titreSection(plusieurs ? `${places} voyageurs` : '1 voyageur', 'places')}
        <Text style={styles.carteTexte}>Vous</Text>
        {accompagnants.map((a, i) => (
          <Text key={i} style={styles.carteTexte}>
            {a.nom.trim() || <Text style={{ color: theme.colors.error }}>Nom à indiquer</Text>}
            {a.enfant ? <Text style={styles.carteTexteDiscret}>  (enfant)</Text> : null}
          </Text>
        ))}
      </View>

      <View style={styles.carte}>
        {titreSection('Montée et descente', 'lieux')}
        <View style={styles.ligneLieu}>
          <View style={[styles.point, { backgroundColor: theme.colors.success }]} />
          <View style={{ flex: 1, minWidth: 0 }}>
            {montee.actif && montee.lieu.trim() ? (
              <>
                <Text style={styles.carteTexte} numberOfLines={2}>{montee.lieu.trim()}</Text>
                <Text style={styles.carteTexteDiscret}>Lieu précis demandé</Text>
              </>
            ) : (
              <NomLieu valeur={departureText} court style={styles.carteTexte} lignes={2} />
            )}
          </View>
        </View>
        <View style={styles.ligneLieu}>
          <View style={[styles.point, { backgroundColor: theme.colors.error }]} />
          <View style={{ flex: 1, minWidth: 0 }}>
            {descente.actif && descente.lieu.trim() ? (
              <>
                <Text style={styles.carteTexte} numberOfLines={2}>{descente.lieu.trim()}</Text>
                <Text style={styles.carteTexteDiscret}>Lieu précis demandé</Text>
              </>
            ) : (
              <NomLieu valeur={destinationText} court style={styles.carteTexte} lignes={2} />
            )}
          </View>
        </View>
      </View>

      <View style={styles.carte}>
        <Text style={[styles.sectionTitre, { marginBottom: 10 }]}>Prix</Text>
        {ligneMontant(`${formatPrice(prixPlace)} × ${places} place${plusieurs ? 's' : ''}`, prixPlace * places)}
        {supMontee > 0 && ligneMontant('Supplément montée', supMontee)}
        {supDescente > 0 && ligneMontant('Supplément descente', supDescente)}
        <View style={styles.separateur} />
        {ligneMontant('Total', total, true)}
      </View>

      <View style={styles.carte}>
        <Text style={[styles.sectionTitre, { marginBottom: 12 }]}>Et ensuite ?</Text>
        {[
          'Le conducteur répond à votre demande. Vous êtes prévenu dès qu’il le fait.',
          'S’il accepte, vous payez dans l’application.',
          'Vous recevez votre billet, à montrer au conducteur le jour du départ.',
        ].map((texte, i) => (
          <View key={i} style={styles.suite}>
            <View style={styles.suiteNumero}><Text style={styles.suiteNumeroTexte}>{i + 1}</Text></View>
            <Text style={styles.suiteTexte}>{texte}</Text>
          </View>
        ))}
      </View>

      <Text style={styles.cgu}>
        En envoyant votre demande, vous acceptez les conditions générales d'utilisation de Zemy.
      </Text>
    </>
  );

  const contenu = { places: etapePlaces, passagers: etapePassagers, lieux: etapeLieux, recap: etapeRecap }[etape];
  const boutonInactif = bookingLoading || placesLibres <= 0;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={precedent}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <View ref={racineRef} style={[styles.ecran, { paddingTop: insets.top, paddingBottom: levee }]}>
        {/* En-tête : retour, titre, fermer, étapes */}
        <View style={styles.entete}>
          <View style={styles.enteteHaut}>
            <TouchableOpacity
              onPress={precedent}
              style={styles.boutonRond}
              accessibilityRole="button"
              accessibilityLabel={index > 0 ? 'Étape précédente' : 'Fermer'}
            >
              <Ionicons name={index > 0 ? 'arrow-back' : 'close'} size={20} color={theme.colors.primary} />
            </TouchableOpacity>
            <Text style={styles.enteteTitre}>Réserver ce trajet</Text>
            {index > 0 ? (
              <TouchableOpacity onPress={onClose} style={styles.boutonRond} accessibilityRole="button" accessibilityLabel="Fermer">
                <Ionicons name="close" size={20} color={theme.colors.textLight} />
              </TouchableOpacity>
            ) : (
              <View style={{ width: 40 }} />
            )}
          </View>
          <StepIndicator
            currentStep={index + 1}
            totalSteps={etapes.length}
            labels={etapes.map((e) => LIBELLES[e])}
            maxStepReached={maxAtteint + 1}
            onStepPress={(n) => sauterA(n - 1)}
          />
        </View>

        {/* Le trajet, rappelé à chaque étape */}
        <View style={styles.trajet}>
          <View style={styles.trajetLieux}>
            <NomLieu valeur={departureText} court sansPrecision style={styles.trajetVille} />
            <Ionicons name="arrow-forward" size={14} color={theme.colors.textMuted} />
            <NomLieu valeur={destinationText} court sansPrecision style={styles.trajetVille} />
          </View>
          <Text style={styles.trajetDetail} numberOfLines={1}>
            {quand}{conducteur ? ` · avec ${conducteur}` : ''}
          </Text>
        </View>

        <ScrollView
          ref={scrollRef}
          style={{ flex: 1 }}
          contentContainerStyle={styles.defilement}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View ref={contenuRef}>{contenu}</View>
        </ScrollView>

        {/* Total toujours visible, et le bouton de l'étape */}
        <View style={[styles.pied, { paddingBottom: levee > 0 ? 10 : Math.max(insets.bottom, 12) }]}>
          <View style={styles.piedTotal}>
            <Text style={styles.piedLibelle}>Total</Text>
            <Text style={styles.piedMontant} numberOfLines={1}>{formatPrice(total)}</Text>
          </View>
          <TouchableOpacity
            style={[styles.boutonPrincipal, boutonInactif && styles.boutonInactif]}
            onPress={suivant}
            disabled={boutonInactif}
            activeOpacity={0.85}
            accessibilityRole="button"
          >
            {bookingLoading ? (
              <ActivityIndicator color={theme.colors.white} />
            ) : (
              <>
                <Text style={styles.boutonPrincipalTexte}>
                  {etape === 'recap' ? 'Envoyer la demande' : 'Continuer'}
                </Text>
                {etape !== 'recap' && <Ionicons name="arrow-forward" size={18} color={theme.colors.white} />}
              </>
            )}
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  ecran: { flex: 1, backgroundColor: theme.colors.background },

  entete: { backgroundColor: theme.colors.white, borderBottomWidth: 1, borderBottomColor: theme.colors.border, paddingBottom: 6 },
  enteteHaut: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 8 },
  enteteTitre: { fontSize: 17, fontWeight: '800', color: theme.colors.text },
  boutonRond: {
    width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center',
    backgroundColor: theme.colors.grayLightest, borderWidth: 1, borderColor: theme.colors.border,
  },

  trajet: { paddingHorizontal: 20, paddingVertical: 12, backgroundColor: theme.colors.white, borderBottomWidth: 1, borderBottomColor: theme.colors.border },
  trajetLieux: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  trajetVille: { fontSize: 15, fontWeight: '800', color: theme.colors.text },
  trajetDetail: { fontSize: 13, color: theme.colors.textLight, marginTop: 3 },

  defilement: { padding: 20, paddingBottom: 32 },
  titreEtape: { fontSize: 22, fontWeight: '800', color: theme.colors.text },
  aideEtape: { fontSize: 14, lineHeight: 20, color: theme.colors.textLight, marginTop: 6, marginBottom: 20 },

  compteur: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: theme.colors.white, borderRadius: 20, padding: 18,
    borderWidth: 1, borderColor: theme.colors.border,
  },
  compteurBouton: {
    width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center',
    backgroundColor: theme.colors.primaryLight,
  },
  compteurBoutonInactif: { backgroundColor: theme.colors.grayLighter },
  compteurCentre: { alignItems: 'center' },
  compteurValeur: { fontSize: 44, fontWeight: '900', color: theme.colors.text, lineHeight: 50 },
  compteurUnite: { fontSize: 14, fontWeight: '600', color: theme.colors.textLight },

  infos: { marginTop: 18, gap: 12 },
  info: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  infoTexte: { flex: 1, fontSize: 14, lineHeight: 20, color: theme.colors.textLight },

  carteLieu: {
    backgroundColor: theme.colors.white, borderRadius: 16, padding: 16, marginBottom: 12,
    borderWidth: 1, borderColor: theme.colors.border,
  },
  carteLieuActive: { borderColor: theme.colors.primary },
  carteLieuHaut: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  pastilleLieu: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  carteLieuTitre: { fontSize: 12, fontWeight: '700', color: theme.colors.textMuted, marginBottom: 2 },
  carteLieuNom: { fontSize: 15, fontWeight: '700', color: theme.colors.text },
  lienLieu: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 12, paddingVertical: 6, alignSelf: 'flex-start' },
  lienLieuTexte: { fontSize: 14, fontWeight: '700', color: theme.colors.primary },
  champsLieu: { marginTop: 14 },
  libelleChamp: { fontSize: 13, fontWeight: '600', color: theme.colors.textLight, marginBottom: 6, marginTop: 4 },
  champ: {
    height: 50, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, marginBottom: 8,
    borderRadius: 12, backgroundColor: theme.colors.background, borderWidth: 1, borderColor: theme.colors.border,
  },
  champErreur: { borderColor: theme.colors.error },
  saisie: { flex: 1, fontSize: 15, fontWeight: '600', color: theme.colors.text },
  devise: { fontSize: 13, fontWeight: '700', color: theme.colors.textLight },
  erreur: { fontSize: 13, fontWeight: '600', color: theme.colors.error, marginBottom: 4 },
  retirer: { alignSelf: 'flex-start', paddingVertical: 6 },
  retirerTexte: { fontSize: 13, fontWeight: '700', color: theme.colors.textLight, textDecorationLine: 'underline' },
  noteSupplement: { fontSize: 13, lineHeight: 19, color: theme.colors.textLight, marginTop: 4 },

  carte: {
    backgroundColor: theme.colors.white, borderRadius: 16, padding: 16, marginBottom: 12,
    borderWidth: 1, borderColor: theme.colors.border,
  },
  sectionTitreLigne: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  sectionTitre: { fontSize: 15, fontWeight: '800', color: theme.colors.text },
  modifier: { fontSize: 14, fontWeight: '700', color: theme.colors.primary },
  carteTexte: { fontSize: 15, fontWeight: '600', color: theme.colors.text, lineHeight: 22 },
  carteTexteDiscret: { fontSize: 13, fontWeight: '500', color: theme.colors.textMuted },
  ligneLieu: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginTop: 4 },
  point: { width: 10, height: 10, borderRadius: 5, marginTop: 6 },

  ligneMontant: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 4 },
  ligneMontantLibelle: { fontSize: 14, color: theme.colors.textLight },
  ligneMontantValeur: { fontSize: 14, fontWeight: '600', color: theme.colors.text },
  ligneMontantFort: { fontSize: 16, fontWeight: '800', color: theme.colors.text },
  separateur: { height: 1, backgroundColor: theme.colors.border, marginVertical: 8 },

  suite: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 10 },
  suiteNumero: {
    width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center',
    backgroundColor: theme.colors.primaryLight,
  },
  suiteNumeroTexte: { fontSize: 12, fontWeight: '800', color: theme.colors.primaryDark },
  suiteTexte: { flex: 1, fontSize: 14, lineHeight: 20, color: theme.colors.text },

  cgu: { fontSize: 12, lineHeight: 17, color: theme.colors.textMuted, textAlign: 'center', marginTop: 4 },

  pied: {
    flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, paddingTop: 12,
    backgroundColor: theme.colors.white, borderTopWidth: 1, borderTopColor: theme.colors.border,
  },
  piedTotal: { flexShrink: 1, minWidth: 0 },
  piedLibelle: { fontSize: 12, fontWeight: '600', color: theme.colors.textLight },
  piedMontant: { fontSize: 19, fontWeight: '900', color: theme.colors.text },
  boutonPrincipal: {
    flex: 1, minHeight: 52, borderRadius: 14, backgroundColor: theme.colors.primary,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 12,
  },
  boutonInactif: { opacity: 0.45 },
  boutonPrincipalTexte: { fontSize: 16, fontWeight: '800', color: theme.colors.white },
});
