/**
 * ==============================================================
 * Fichier : CarteMonTrajet.tsx
 *
 * Description :
 * Carte d'un trajet dans « Mes trajets » (réservation du passager ou trajet
 * publié du conducteur). Même lecture que la carte des résultats de recherche :
 * heure et lieu de montée, durée, heure et lieu d'arrivée ; puis le statut en
 * clair, une phrase qui dit quoi faire et au plus deux boutons.
 *
 * Projet : Zemy
 * ==============================================================
 */
import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { theme } from '../../../styles/theme';
import { formatPrice } from '../../../utils/money';
import { formaterDepart, heureCourte } from '../../../utils/dates';
import NomLieu from '../../../components/common/NomLieu';
import ProfileAvatar from '../../../components/common/ProfileAvatar';
import { textePlacesReservees } from '../resolution/etat-carte';
import type { ActionTrajet, EtatTrajet, TonTrajet } from '../resolution/etat-carte';

export const COULEURS_TON: Record<TonTrajet, { texte: string; fond: string; bordure: string }> = {
  action: { texte: '#B45309', fond: '#FEF3C7', bordure: '#FCD34D' },
  direct: { texte: '#1D4ED8', fond: '#DBEAFE', bordure: '#93C5FD' },
  confirme: { texte: '#047857', fond: '#D1FAE5', bordure: theme.colors.border },
  attente: { texte: '#475569', fond: '#F1F5F9', bordure: theme.colors.border },
  neutre: { texte: '#475569', fond: '#F1F5F9', bordure: theme.colors.border },
  echec: { texte: '#B91C1C', fond: '#FEE2E2', bordure: theme.colors.border },
};

interface Props {
  etat: EtatTrajet;
  /** Afficher le jour (inutile sous un titre de jour) */
  afficherJour?: boolean;
  onPress: () => void;
  onAction: (action: ActionTrajet) => void;
  /** Action en cours (bouton désactivé) */
  occupe?: boolean;
}

function dureeTexte(min?: number): string {
  if (!min || min <= 0) return '';
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h > 0 ? `${h} h${m > 0 ? ` ${String(m).padStart(2, '0')}` : ''}` : `${m} min`;
}

export function CarteMonTrajet({ etat, afficherJour = false, onPress, onAction, occupe = false }: Props) {
  const ton = COULEURS_TON[etat.ton];
  const mettreEnAvant = etat.ton === 'action' || etat.ton === 'direct';
  const duree = dureeTexte(etat.dureeMin);
  const passe = etat.groupe === 'historique';

  return (
    <TouchableOpacity
      activeOpacity={0.92}
      onPress={onPress}
      style={[styles.carte, mettreEnAvant && { borderColor: ton.bordure, borderWidth: 1.5 }]}
      accessibilityRole="button"
      accessibilityLabel={`${etat.statut}. ${etat.depart.split('|||')[0]} vers ${etat.arrivee.split('|||')[0]}`}
    >
      {/* Statut et montant */}
      <View style={styles.ligneHaut}>
        <View style={[styles.pastille, { backgroundColor: ton.fond }]}>
          <View style={[styles.point, { backgroundColor: ton.texte }]} />
          <Text style={[styles.pastilleTexte, { color: ton.texte }]} numberOfLines={1}>{etat.statut}</Text>
        </View>
        {etat.montant ? (
          <View style={styles.montant}>
            <Text style={[styles.montantValeur, passe && styles.texteEteint]}>{formatPrice(etat.montant)}</Text>
            {etat.libelleMontant ? <Text style={styles.montantLibelle}>{etat.libelleMontant}</Text> : null}
          </View>
        ) : null}
      </View>

      {/* Itinéraire : heure, point, lieu (comme les résultats de recherche) */}
      <View style={styles.itineraire}>
        <View style={styles.ligneLieu}>
          <Text style={[styles.heure, passe && styles.texteEteint]}>{heureCourte(etat.heureDepart) || '—'}</Text>
          <View style={styles.repere}>
            <View style={[styles.rond, { borderColor: theme.colors.primary }]} />
            <View style={styles.trait} />
          </View>
          <NomLieu valeur={etat.depart} court style={[styles.lieu, passe && styles.texteEteint]} styleConteneur={styles.lieuConteneur} />
        </View>
        <View style={styles.ligneDuree}>
          <View style={styles.colonneHeure} />
          <View style={styles.repere}><View style={[styles.trait, { minHeight: 14 }]} /></View>
          <Text style={styles.duree}>{duree}</Text>
        </View>
        <View style={styles.ligneLieu}>
          <Text style={[styles.heure, passe && styles.texteEteint]}>{heureCourte(etat.heureArrivee) || ''}</Text>
          <View style={styles.repere}>
            <View style={[styles.rond, { borderColor: theme.colors.secondary, backgroundColor: theme.colors.secondary }]} />
          </View>
          <NomLieu valeur={etat.arrivee} court style={[styles.lieu, passe && styles.texteEteint]} styleConteneur={styles.lieuConteneur} />
        </View>
      </View>

      {afficherJour || etat.heureDepartConducteur ? (
        <View style={styles.ligneJour}>
          <Ionicons name="calendar-outline" size={13} color={theme.colors.textMuted} />
          <Text style={styles.jour}>
            {afficherJour ? formaterDepart(etat.date) : ''}
            {afficherJour && etat.heureDepartConducteur ? ' · ' : ''}
            {etat.heureDepartConducteur ? `Le conducteur part à ${heureCourte(etat.heureDepartConducteur)}` : ''}
          </Text>
        </View>
      ) : null}

      {/* Qui : le conducteur (passager) ou les places (conducteur) */}
      <View style={styles.separateur} />
      {etat.role === 'passenger' ? (
        <View style={styles.lignePersonne}>
          <ProfileAvatar name={etat.conducteurNom} url={etat.conducteurAvatar} size={32} />
          <View style={styles.personneTextes}>
            <View style={styles.ligneNom}>
              <Text style={styles.nom} numberOfLines={1}>{etat.conducteurNom || 'Conducteur'}</Text>
              {etat.conducteurNote ? (
                <View style={styles.note}>
                  <Ionicons name="star" size={11} color="#EAB308" />
                  <Text style={styles.noteTexte}>{etat.conducteurNote.toFixed(1)}</Text>
                </View>
              ) : null}
            </View>
            {etat.vehicule ? <Text style={styles.vehicule} numberOfLines={1}>{etat.vehicule}</Text> : null}
          </View>
          <View style={styles.places}>
            <Ionicons name="person-outline" size={13} color={theme.colors.textLight} />
            <Text style={styles.placesTexte}>{etat.places} place{(etat.places || 1) > 1 ? 's' : ''}</Text>
          </View>
        </View>
      ) : (
        <View style={styles.lignePersonne}>
          <View style={styles.iconePlaces}>
            <Ionicons name="people-outline" size={16} color={theme.colors.primary} />
          </View>
          <Text style={styles.nom}>
            {textePlacesReservees(etat.placesReservees || 0, etat.placesTotal || 0)}
          </Text>
        </View>
      )}

      {/* Ce qui se passe, quoi faire */}
      {etat.message ? (
        <Text style={[styles.message, mettreEnAvant && { color: ton.texte }]}>{etat.message}</Text>
      ) : null}

      {etat.actions.length > 0 ? (
        <View style={styles.actions}>
          {etat.actions.map((action) => {
            const danger = action.type === 'annuler_demande' || action.type === 'refuser_offre';
            return (
              <TouchableOpacity
                key={action.type}
                disabled={occupe}
                onPress={() => onAction(action)}
                activeOpacity={0.85}
                style={[
                  styles.bouton,
                  action.primaire ? styles.boutonPrincipal : styles.boutonSecondaire,
                  occupe && { opacity: 0.6 },
                ]}
              >
                <Text
                  style={[
                    styles.boutonTexte,
                    action.primaire ? styles.boutonTextePrincipal : danger ? styles.boutonTexteDanger : styles.boutonTexteSecondaire,
                  ]}
                  numberOfLines={1}
                >
                  {action.libelle}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      ) : null}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  carte: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 12,
    elevation: 2,
  },
  ligneHaut: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10, marginBottom: 14 },
  pastille: {
    flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 5,
    borderRadius: 999, flexShrink: 1,
  },
  point: { width: 7, height: 7, borderRadius: 4 },
  pastilleTexte: { fontSize: 12, fontWeight: '700', flexShrink: 1 },
  montant: { alignItems: 'flex-end' },
  montantValeur: { fontSize: 16, fontWeight: '800', color: theme.colors.text },
  montantLibelle: { fontSize: 10, fontWeight: '500', color: theme.colors.textMuted, marginTop: 1 },
  texteEteint: { color: theme.colors.textLight },

  itineraire: {},
  ligneLieu: { flexDirection: 'row', alignItems: 'flex-start' },
  ligneDuree: { flexDirection: 'row', alignItems: 'center', minHeight: 16 },
  heure: { width: 46, fontSize: 14, fontWeight: '700', color: theme.colors.text, paddingTop: 1 },
  colonneHeure: { width: 46 },
  repere: { width: 16, alignItems: 'center', alignSelf: 'stretch' },
  rond: { width: 9, height: 9, borderRadius: 5, borderWidth: 2, backgroundColor: '#FFFFFF', marginTop: 5 },
  trait: { width: 2, flex: 1, backgroundColor: '#CBD5E1', borderRadius: 1 },
  lieuConteneur: { flex: 1, minWidth: 0, paddingLeft: 8, paddingBottom: 2 },
  lieu: { fontSize: 14, fontWeight: '600', color: theme.colors.text },
  duree: { flex: 1, paddingLeft: 8, fontSize: 11, color: theme.colors.textMuted, fontWeight: '500' },

  ligneJour: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 },
  jour: { flex: 1, fontSize: 12, color: theme.colors.textLight, fontWeight: '500' },

  separateur: { height: 1, backgroundColor: '#F1F5F9', marginVertical: 12 },
  lignePersonne: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  personneTextes: { flex: 1, minWidth: 0 },
  ligneNom: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  nom: { fontSize: 13, fontWeight: '600', color: theme.colors.text, flexShrink: 1 },
  note: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  noteTexte: { fontSize: 11, fontWeight: '600', color: theme.colors.textLight },
  vehicule: { fontSize: 12, color: theme.colors.textMuted, marginTop: 1 },
  places: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  placesTexte: { fontSize: 12, fontWeight: '600', color: theme.colors.textLight },
  iconePlaces: {
    width: 32, height: 32, borderRadius: 16, backgroundColor: theme.colors.primaryLight,
    alignItems: 'center', justifyContent: 'center',
  },

  message: { fontSize: 13, lineHeight: 18, color: theme.colors.textLight, marginTop: 12 },

  actions: { flexDirection: 'row', gap: 8, marginTop: 14 },
  bouton: { flex: 1, minHeight: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  boutonPrincipal: { backgroundColor: theme.colors.primary },
  boutonSecondaire: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: theme.colors.border },
  boutonTexte: { fontSize: 14, fontWeight: '700' },
  boutonTextePrincipal: { color: '#FFFFFF' },
  boutonTexteSecondaire: { color: theme.colors.text },
  boutonTexteDanger: { color: '#B91C1C' },
});
