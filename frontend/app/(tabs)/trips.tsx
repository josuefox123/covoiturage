/**
 * ==============================================================
 * Fichier : trips.tsx (onglet « Trajets »)
 *
 * Description :
 * Mes trajets, en passager (réservations) ou en conducteur (trajets publiés).
 * « À venir » : ce qui se passe en ce moment, puis les prochains jours ;
 * « Historique » : les trajets passés, par mois. Chaque carte dit où en est le
 * trajet et ce qu'il reste à faire, avec des boutons qui le font vraiment.
 *
 * Projet : Zemy
 * ==============================================================
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect, useNavigation, useRouter } from 'expo-router';
import { theme } from '../../src/styles/theme';
import { useAuth } from '../../src/context/AuthContext';
import { CustomAlert } from '../../src/utils/CustomAlert';
import { formaterDepart } from '../../src/utils/dates';
import BandeauRappels from '../../src/features/rappels/BandeauRappels';
import { useRappels } from '../../src/features/rappels/RappelsContext';
import { CarteMonTrajet } from '../../src/features/mes-trajets/composants/CarteMonTrajet';
import { NoterConducteur } from '../../src/features/mes-trajets/composants/NoterConducteur';
import {
  ActionTrajet, EtatTrajet, RoleTrajet, etatReservation, etatTrajetPublie,
} from '../../src/features/mes-trajets/resolution/etat-carte';

type Onglet = 'avenir' | 'historique';
type Ligne =
  | { type: 'titre'; cle: string; titre: string; enDirect?: boolean }
  | { type: 'carte'; cle: string; etat: EtatTrajet; afficherJour: boolean };

const CLE_NOTES = 'zemy_trajets_notes';
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const DEMANDES_EN_ATTENTE = ['pending', 'pending_driver'];

function moisDe(date: string): string {
  const m = /^(\d{4})-(\d{2})/.exec(date || '');
  return m ? `${MOIS[Number(m[2]) - 1]} ${m[1]}` : 'Date inconnue';
}

/** Lignes de la liste : « En ce moment », puis un titre par jour (à venir) ou par mois (historique). */
function construireLignes(etats: EtatTrajet[], onglet: Onglet): Ligne[] {
  const lignes: Ligne[] = [];
  if (onglet === 'avenir') {
    const maintenant = etats.filter((e) => e.groupe === 'maintenant').sort((a, b) => a.instant - b.instant);
    if (maintenant.length) {
      lignes.push({ type: 'titre', cle: 't-maintenant', titre: 'En ce moment', enDirect: true });
      maintenant.forEach((e) => lignes.push({ type: 'carte', cle: e.cle, etat: e, afficherJour: true }));
    }
    let jour = '';
    etats.filter((e) => e.groupe === 'avenir').sort((a, b) => a.instant - b.instant).forEach((e) => {
      if (e.date !== jour) {
        jour = e.date;
        lignes.push({ type: 'titre', cle: `t-${jour}`, titre: formaterDepart(jour) || 'Date inconnue' });
      }
      lignes.push({ type: 'carte', cle: e.cle, etat: e, afficherJour: false });
    });
  } else {
    let mois = '';
    etats.filter((e) => e.groupe === 'historique').sort((a, b) => b.instant - a.instant).forEach((e) => {
      const m = moisDe(e.date);
      if (m !== mois) {
        mois = m;
        lignes.push({ type: 'titre', cle: `t-${m}`, titre: m.charAt(0).toUpperCase() + m.slice(1) });
      }
      lignes.push({ type: 'carte', cle: e.cle, etat: e, afficherJour: true });
    });
  }
  return lignes;
}

export default function TripsScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const { user, authFetch } = useAuth();
  const { rafraichir: rafraichirRappels } = useRappels();

  const [role, setRole] = useState<RoleTrajet>('passenger');
  const [onglet, setOnglet] = useState<Onglet>('avenir');
  const [reservations, setReservations] = useState<any[]>([]);
  const [trajetsPublies, setTrajetsPublies] = useState<any[]>([]);
  const [demandesParTrajet, setDemandesParTrajet] = useState<Record<string, number>>({});
  const [notesDonnees, setNotesDonnees] = useState<string[]>([]);
  const [chargement, setChargement] = useState(true);
  const [donneesRecues, setDonneesRecues] = useState(false);
  const [actualisation, setActualisation] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [occupe, setOccupe] = useState<string | null>(null);
  const [aNoter, setANoter] = useState<EtatTrajet | null>(null);
  const [envoiNote, setEnvoiNote] = useState(false);
  const [horloge, setHorloge] = useState(Date.now());
  const listeRef = useRef<FlatList<Ligne>>(null);
  const roleChoisi = useRef(false);

  // Remonter en haut quand on touche l'onglet ; « Départ dans X min » se met à jour chaque minute
  useEffect(() => navigation.addListener('tabPress' as any, () => listeRef.current?.scrollToOffset({ offset: 0, animated: true })), [navigation]);
  useEffect(() => {
    const t = setInterval(() => setHorloge(Date.now()), 60000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    AsyncStorage.getItem(CLE_NOTES).then((v) => { if (v) setNotesDonnees(JSON.parse(v)); }).catch(() => {});
  }, []);

  /** Toutes les pages d'une liste (100 par page) : avant, seules les 20 premières étaient lues. */
  const chargerTout = useCallback(async (chemin: string) => {
    const liste: any[] = [];
    let adresse: string | null = `${chemin}${chemin.includes('?') ? '&' : '?'}page_size=100`;
    for (let page = 0; adresse && page < 10; page++) {
      const data: any = await authFetch(adresse);
      if (Array.isArray(data)) { liste.push(...data); break; }
      liste.push(...(data?.results || []));
      const suivante: string | null = data?.next || null;
      const i = suivante ? suivante.indexOf('/api/') : -1;
      adresse = suivante && i >= 0 ? suivante.slice(i + 4) : null;
    }
    return liste;
  }, [authFetch]);

  const charger = useCallback(async (actualiser = false) => {
    if (!user) { setChargement(false); return; }
    actualiser ? setActualisation(true) : setChargement(true);
    try {
      const [mesReservations, mesTrajets] = await Promise.all([
        chargerTout(`/bookings/?passenger=${user.id}`),
        chargerTout(`/rides/?driver=${user.id}`),
      ]);
      setReservations(mesReservations);
      setTrajetsPublies(mesTrajets);
      setDonneesRecues(true);
      setErreur(null);
      // Demandes de passagers à traiter, par trajet publié
      if (mesTrajets.length) {
        try {
          const recues = await chargerTout(`/bookings/?ride_driver=${user.id}`);
          const compte: Record<string, number> = {};
          recues.forEach((b) => {
            if (!DEMANDES_EN_ATTENTE.includes(String(b.status))) return;
            const id = String(b.ride_details?.id || b.ride || '');
            if (id) compte[id] = (compte[id] || 0) + 1;
          });
          setDemandesParTrajet(compte);
        } catch {
          // Sans le nombre de demandes, les cartes restent justes (« Publié »)
        }
      } else {
        setDemandesParTrajet({});
      }
      setHorloge(Date.now());
    } catch (e: any) {
      setErreur(e?.message || 'Impossible de charger vos trajets.');
    } finally {
      setChargement(false);
      setActualisation(false);
    }
  }, [user, chargerTout]);

  useFocusEffect(useCallback(() => { charger(); }, [charger]));

  const onActualiser = useCallback(() => {
    rafraichirRappels();
    charger(true);
  }, [charger, rafraichirRappels]);

  // ─── États des cartes ────────────────────────────────────────────────
  const etatsPassager = useMemo(
    () => reservations.map((b) => etatReservation(b, {
      maintenant: horloge,
      dejaNote: notesDonnees.includes(String(b?.ride_details?.id || b?.ride || '')),
    })),
    [reservations, horloge, notesDonnees],
  );
  const etatsConducteur = useMemo(
    () => trajetsPublies.map((r) => etatTrajetPublie(r, { maintenant: horloge, demandes: demandesParTrajet[String(r.id)] || 0 })),
    [trajetsPublies, horloge, demandesParTrajet],
  );

  const actifs = (etats: EtatTrajet[]) => etats.filter((e) => e.groupe !== 'historique');
  const aFaire = (etats: EtatTrajet[]) => etats.some((e) => e.groupe !== 'historique' && e.ton === 'action');

  // Au premier chargement réussi : ouvrir le rôle qui a des trajets à venir
  // (pas avant : au lancement, l'utilisateur n'est pas encore connu et les listes sont vides)
  useEffect(() => {
    if (!donneesRecues || roleChoisi.current) return;
    roleChoisi.current = true;
    if (!actifs(etatsPassager).length && actifs(etatsConducteur).length) setRole('driver');
  }, [donneesRecues, etatsPassager, etatsConducteur]);

  const etats = role === 'passenger' ? etatsPassager : etatsConducteur;
  const nbAvenir = actifs(etats).length;
  const nbHistorique = etats.length - nbAvenir;
  const lignes = useMemo(() => construireLignes(etats, onglet), [etats, onglet]);

  // ─── Actions ─────────────────────────────────────────────────────────
  const ouvrir = (e: EtatTrajet) => {
    if (!e.rideId) return;
    if (e.role === 'driver') {
      router.push(`/ride-management/${e.rideId}` as any);
      return;
    }
    const params: Record<string, string> = { departure: e.depart, destination: e.arrivee };
    if (e.departureWaypointOrder !== null && e.departureWaypointOrder !== undefined
      && e.arrivalWaypointOrder !== null && e.arrivalWaypointOrder !== undefined) {
      params.dep_waypoint_order = String(e.departureWaypointOrder);
      params.arr_waypoint_order = String(e.arrivalWaypointOrder);
    }
    router.push({ pathname: `/ride/${e.rideId}`, params } as any);
  };

  const executer = async (cle: string, travail: () => Promise<void>, erreurParDefaut: string) => {
    setOccupe(cle);
    try {
      await travail();
    } catch (err: any) {
      CustomAlert.alert('Erreur', err?.message || erreurParDefaut);
    } finally {
      setOccupe(null);
    }
  };

  const onAction = (e: EtatTrajet, action: ActionTrajet) => {
    const bookingId = e.bookingId;
    switch (action.type) {
      case 'payer':
        if (bookingId) router.push({ pathname: '/payment', params: { booking_id: bookingId, amount: String(e.montant || 0) } } as any);
        return;
      case 'billet':
        if (bookingId) router.push({ pathname: '/payment/success', params: { booking_id: bookingId, amount: String(e.montant || 0) } } as any);
        return;
      case 'accepter_offre':
        if (!bookingId) return;
        executer(e.cle, async () => {
          const data = await authFetch(`/bookings/${bookingId}/passenger_accept/`, { method: 'POST' });
          await charger(true);
          if (data && !data.error) {
            router.push({ pathname: '/payment', params: { booking_id: bookingId, amount: String(data.amount_paid_online || data.price || e.montant || 0) } } as any);
          }
        }, "Impossible d'accepter l'offre.");
        return;
      case 'refuser_offre':
        if (!bookingId) return;
        CustomAlert.alert("Refuser l'offre ?", 'Votre demande pour ce trajet sera abandonnée.', [
          { text: 'Garder', style: 'cancel' },
          { text: 'Refuser', style: 'destructive', onPress: () => executer(e.cle, async () => {
            await authFetch(`/bookings/${bookingId}/passenger_reject/`, { method: 'POST' });
            await charger(true);
          }, "Impossible de refuser l'offre.") },
        ]);
        return;
      case 'annuler_demande':
        if (!bookingId) return;
        CustomAlert.alert('Annuler la demande ?', 'Le conducteur ne la verra plus.', [
          { text: 'Garder', style: 'cancel' },
          { text: 'Annuler la demande', style: 'destructive', onPress: () => executer(e.cle, async () => {
            await authFetch(`/bookings/${bookingId}/cancel/`, { method: 'POST' });
            await charger(true);
          }, "Impossible d'annuler la demande.") },
        ]);
        return;
      case 'message':
        executer(e.cle, async () => {
          const conv = await authFetch('/conversations/ride-chat/', { method: 'POST', body: JSON.stringify({ ride_id: e.rideId }) });
          if (conv?.id) router.push(`/chat/${conv.id}` as any);
        }, "Impossible d'ouvrir la conversation.");
        return;
      case 'noter':
        setANoter(e);
        return;
      case 'chercher':
        router.navigate('/(tabs)/home' as any);
        return;
      case 'suivre':
      case 'gerer':
      default:
        ouvrir(e);
    }
  };

  const memoriserNote = async (rideId: string) => {
    const liste = Array.from(new Set([...notesDonnees, rideId]));
    setNotesDonnees(liste);
    AsyncStorage.setItem(CLE_NOTES, JSON.stringify(liste)).catch(() => {});
  };

  const envoyerNote = async (note: number) => {
    if (!aNoter?.conducteurId) return;
    setEnvoiNote(true);
    try {
      await authFetch(`/users/${aNoter.conducteurId}/rate/`, {
        method: 'POST', body: JSON.stringify({ rating: note, ride: aNoter.rideId }),
      });
      await memoriserNote(aNoter.rideId);
      setANoter(null);
      CustomAlert.alert('Merci !', 'Votre note a été envoyée.');
    } catch (err: any) {
      const texte = String(err?.message || '');
      if (/déjà noté/i.test(texte)) await memoriserNote(aNoter.rideId);
      setANoter(null);
      CustomAlert.alert('Note non envoyée', texte || "Impossible d'envoyer la note.");
    } finally {
      setEnvoiNote(false);
    }
  };

  // ─── Rendu ───────────────────────────────────────────────────────────
  const BoutonRole = ({ valeur, libelle, icone }: { valeur: RoleTrajet; libelle: string; icone: keyof typeof Ionicons.glyphMap }) => {
    const actif = role === valeur;
    const liste = valeur === 'passenger' ? etatsPassager : etatsConducteur;
    const n = actifs(liste).length;
    return (
      <TouchableOpacity
        style={[styles.segment, actif && styles.segmentActif]}
        onPress={() => setRole(valeur)}
        activeOpacity={0.85}
        accessibilityRole="tab"
        accessibilityState={{ selected: actif }}
      >
        <Ionicons name={icone} size={16} color={actif ? theme.colors.primary : theme.colors.textMuted} />
        <Text style={[styles.segmentTexte, actif && styles.segmentTexteActif]}>{libelle}</Text>
        {n > 0 ? <Text style={[styles.segmentCompte, actif && styles.segmentCompteActif]}>{n}</Text> : null}
        {aFaire(liste) ? <View style={styles.pointAFaire} /> : null}
      </TouchableOpacity>
    );
  };

  const BoutonOnglet = ({ valeur, libelle, n }: { valeur: Onglet; libelle: string; n: number }) => {
    const actif = onglet === valeur;
    return (
      <TouchableOpacity
        style={styles.onglet}
        onPress={() => setOnglet(valeur)}
        accessibilityRole="tab"
        accessibilityState={{ selected: actif }}
      >
        <Text style={[styles.ongletTexte, actif && styles.ongletTexteActif]}>
          {libelle}{n > 0 ? ` (${n})` : ''}
        </Text>
        <View style={[styles.ongletTrait, actif && styles.ongletTraitActif]} />
      </TouchableOpacity>
    );
  };

  const vide = () => {
    if (erreur) {
      return (
        <View style={styles.vide}>
          <Ionicons name="cloud-offline-outline" size={44} color="#CBD5E1" />
          <Text style={styles.videTitre}>Trajets indisponibles</Text>
          <Text style={styles.videTexte}>{erreur}</Text>
          <TouchableOpacity style={styles.videBouton} onPress={() => charger()}>
            <Text style={styles.videBoutonTexte}>Réessayer</Text>
          </TouchableOpacity>
        </View>
      );
    }
    if (onglet === 'historique') {
      return (
        <View style={styles.vide}>
          <Ionicons name="time-outline" size={44} color="#CBD5E1" />
          <Text style={styles.videTitre}>Aucun trajet passé</Text>
          <Text style={styles.videTexte}>
            {role === 'passenger' ? 'Vos trajets terminés ou annulés apparaîtront ici.' : 'Vos trajets effectués ou annulés apparaîtront ici.'}
          </Text>
        </View>
      );
    }
    const passager = role === 'passenger';
    return (
      <View style={styles.vide}>
        <Ionicons name={passager ? 'search-outline' : 'car-outline'} size={44} color="#CBD5E1" />
        <Text style={styles.videTitre}>{passager ? 'Aucun trajet prévu' : 'Aucun trajet publié à venir'}</Text>
        <Text style={styles.videTexte}>
          {passager ? 'Réservez une place sur un trajet publié près de chez vous.' : 'Publiez un trajet pour recevoir des passagers.'}
        </Text>
        <TouchableOpacity
          style={styles.videBouton}
          onPress={() => router.navigate((passager ? '/(tabs)/home' : '/(tabs)/publish') as any)}
        >
          <Text style={styles.videBoutonTexte}>{passager ? 'Rechercher un trajet' : 'Publier un trajet'}</Text>
        </TouchableOpacity>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.ecran} edges={['top']}>
      <View style={styles.entete}>
        <Text style={styles.titre}>Mes trajets</Text>
        <View style={styles.segments}>
          <BoutonRole valeur="passenger" libelle="Passager" icone="person-outline" />
          <BoutonRole valeur="driver" libelle="Conducteur" icone="car-outline" />
        </View>
        <View style={styles.onglets}>
          <BoutonOnglet valeur="avenir" libelle="À venir" n={nbAvenir} />
          <BoutonOnglet valeur="historique" libelle="Historique" n={nbHistorique} />
        </View>
      </View>

      {chargement && !actualisation && !reservations.length && !trajetsPublies.length ? (
        <View style={styles.centre}>
          <ActivityIndicator size="large" color={theme.colors.primary} />
          <Text style={styles.chargementTexte}>Chargement de vos trajets…</Text>
        </View>
      ) : (
        <FlatList
          ref={listeRef}
          data={lignes}
          keyExtractor={(l) => l.cle}
          contentContainerStyle={styles.liste}
          showsVerticalScrollIndicator={false}
          ListHeaderComponent={<BandeauRappels />}
          ListEmptyComponent={vide()}
          refreshControl={
            <RefreshControl refreshing={actualisation} onRefresh={onActualiser}
              colors={[theme.colors.primary]} tintColor={theme.colors.primary} />
          }
          renderItem={({ item }) => item.type === 'titre' ? (
            <View style={styles.titreSection}>
              {item.enDirect ? <View style={styles.pointDirect} /> : null}
              <Text style={styles.titreSectionTexte}>{item.titre}</Text>
            </View>
          ) : (
            <CarteMonTrajet
              etat={item.etat}
              afficherJour={item.afficherJour}
              occupe={occupe === item.etat.cle}
              onPress={() => ouvrir(item.etat)}
              onAction={(a) => onAction(item.etat, a)}
            />
          )}
        />
      )}

      <NoterConducteur
        visible={!!aNoter}
        nomConducteur={aNoter?.conducteurNom}
        envoi={envoiNote}
        onEnvoyer={envoyerNote}
        onFermer={() => setANoter(null)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  ecran: { flex: 1, backgroundColor: theme.colors.background },
  entete: {
    backgroundColor: '#FFFFFF', paddingHorizontal: 16, paddingTop: 12,
    borderBottomWidth: 1, borderBottomColor: '#EEF2F7',
  },
  titre: { fontSize: 24, fontWeight: '800', color: theme.colors.text, letterSpacing: -0.3, marginBottom: 12 },
  segments: { flexDirection: 'row', backgroundColor: '#F1F5F9', borderRadius: 14, padding: 4, gap: 4 },
  segment: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    minHeight: 42, borderRadius: 11,
  },
  segmentActif: {
    backgroundColor: '#FFFFFF',
    shadowColor: '#0F172A', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.08, shadowRadius: 4, elevation: 2,
  },
  segmentTexte: { fontSize: 14, fontWeight: '600', color: theme.colors.textMuted },
  segmentTexteActif: { color: theme.colors.text, fontWeight: '700' },
  segmentCompte: {
    fontSize: 11, fontWeight: '700', color: theme.colors.textMuted, backgroundColor: '#E2E8F0',
    paddingHorizontal: 6, paddingVertical: 1, borderRadius: 8, overflow: 'hidden',
  },
  segmentCompteActif: { color: theme.colors.primary, backgroundColor: theme.colors.primaryLight },
  pointAFaire: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#F59E0B' },
  onglets: { flexDirection: 'row', marginTop: 8 },
  onglet: { flex: 1, alignItems: 'center', paddingTop: 10 },
  ongletTexte: { fontSize: 14, fontWeight: '600', color: theme.colors.textMuted, paddingBottom: 10 },
  ongletTexteActif: { color: theme.colors.primary, fontWeight: '700' },
  ongletTrait: { height: 3, alignSelf: 'stretch', marginHorizontal: 24, borderRadius: 2, backgroundColor: 'transparent' },
  ongletTraitActif: { backgroundColor: theme.colors.primary },

  liste: { padding: 16, paddingBottom: 110 },
  titreSection: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6, marginBottom: 10 },
  titreSectionTexte: { fontSize: 15, fontWeight: '700', color: theme.colors.text },
  pointDirect: { width: 8, height: 8, borderRadius: 4, backgroundColor: theme.colors.primary },

  centre: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 30 },
  chargementTexte: { marginTop: 12, fontSize: 14, color: theme.colors.textMuted, fontWeight: '500' },
  vide: { alignItems: 'center', paddingVertical: 48, paddingHorizontal: 24 },
  videTitre: { fontSize: 17, fontWeight: '700', color: theme.colors.text, marginTop: 14, textAlign: 'center' },
  videTexte: { fontSize: 14, color: theme.colors.textLight, marginTop: 6, textAlign: 'center', lineHeight: 20 },
  videBouton: {
    marginTop: 20, minHeight: 46, paddingHorizontal: 22, borderRadius: 12,
    backgroundColor: theme.colors.primary, alignItems: 'center', justifyContent: 'center',
  },
  videBoutonTexte: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
});
