/**
 * ==============================================================
 * Fichier : [document].tsx
 *
 * Description :
 * Documents légaux de Zemy : /legal/cgu et /legal/confidentialite.
 *
 * Projet : Zemy
 * ==============================================================
 */
import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import EcranDocument from '../../src/features/legal/EcranDocument';

export default function DocumentLegalScreen() {
  const { document } = useLocalSearchParams<{ document?: string }>();
  return <EcranDocument id={document === 'confidentialite' ? 'confidentialite' : 'cgu'} />;
}
