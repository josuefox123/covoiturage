<!--
==========================================================
Fichier :
HeroIllustration.vue

Description :
Illustration décorative du bandeau d'accueil : un téléphone en relief qui
affiche un trajet Zemy (départ, itinéraire, arrivée), une réservation
confirmée et une pièce en FCFA. Purement décorative (aria-hidden).

Projet :
Zemy
==========================================================
-->
<template>
  <svg viewBox="0 0 280 220" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id="hz-body" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#1E40AF" />
        <stop offset="1" stop-color="#13203B" />
      </linearGradient>
      <linearGradient id="hz-side" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#0E1A33" />
        <stop offset="1" stop-color="#0A1326" />
      </linearGradient>
      <linearGradient id="hz-screen" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#F4F8FF" />
        <stop offset="1" stop-color="#DCE8FF" />
      </linearGradient>
      <linearGradient id="hz-glass" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#FFFFFF" stop-opacity="0.55" />
        <stop offset="1" stop-color="#FFFFFF" stop-opacity="0.18" />
      </linearGradient>
      <linearGradient id="hz-coin" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#FFD54A" />
        <stop offset="1" stop-color="#F2A900" />
      </linearGradient>
      <filter id="hz-shadow" x="-30%" y="-30%" width="160%" height="160%">
        <feDropShadow dx="0" dy="14" stdDeviation="12" flood-color="#0B1F5C" flood-opacity="0.45" />
      </filter>
    </defs>

    <!-- ombre au sol -->
    <ellipse cx="160" cy="205" rx="78" ry="9" fill="#0B1F5C" opacity="0.28" />

    <!-- téléphone incliné -->
    <g transform="rotate(-10 160 110)" filter="url(#hz-shadow)">
      <rect x="114" y="14" width="104" height="186" rx="22" fill="url(#hz-side)" />
      <rect x="106" y="8" width="104" height="186" rx="22" fill="url(#hz-body)" />
      <rect x="113" y="16" width="90" height="170" rx="16" fill="url(#hz-screen)" />
      <rect x="143" y="21" width="30" height="5" rx="2.5" fill="#13203B" opacity="0.85" />

      <!-- carte : routes -->
      <path d="M113 70 L203 52 M113 118 L203 96 M140 16 L152 186 M178 16 L186 186" stroke="#C9D8F5" stroke-width="6" stroke-linecap="round" />
      <!-- itinéraire -->
      <path d="M128 150 C 140 128, 150 120, 160 108 S 182 80, 188 62" stroke="#2563EB" stroke-width="4" stroke-linecap="round" stroke-dasharray="1 8" />
      <circle cx="128" cy="150" r="6" fill="#FFFFFF" stroke="#2563EB" stroke-width="3.5" />
      <!-- arrivée -->
      <path d="M188 40 c-8 0 -13 6 -13 13 c0 9 13 21 13 21 s13 -12 13 -21 c0 -7 -5 -13 -13 -13z" fill="#FFC20E" stroke="#13203B" stroke-width="2.5" />
      <circle cx="188" cy="53" r="4.5" fill="#13203B" />

      <!-- fiche du trajet -->
      <rect x="120" y="152" width="76" height="27" rx="9" fill="#FFFFFF" />
      <circle cx="132" cy="165.5" r="7" fill="#2563EB" />
      <path d="M128.5 166.5 h7 l-1.2 -3 h-4.6z" fill="#FFFFFF" />
      <rect x="143" y="159" width="34" height="4.5" rx="2.25" fill="#13203B" />
      <rect x="143" y="168" width="22" height="4" rx="2" fill="#9AA8C7" />
    </g>

    <!-- réservation confirmée (verre dépoli) -->
    <g>
      <rect x="18" y="64" width="104" height="44" rx="14" fill="url(#hz-glass)" stroke="#FFFFFF" stroke-opacity="0.6" />
      <circle cx="40" cy="86" r="11" fill="#22C55E" />
      <path d="M35 86.5 l3.5 3.5 l6.5 -7" stroke="#FFFFFF" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" />
      <rect x="58" y="78" width="50" height="6" rx="3" fill="#FFFFFF" />
      <rect x="58" y="89" width="32" height="5" rx="2.5" fill="#FFFFFF" opacity="0.7" />
    </g>

    <!-- pièce FCFA -->
    <g transform="translate(226 112)">
      <circle r="24" fill="#C98A00" transform="translate(3 4)" />
      <circle r="24" fill="url(#hz-coin)" />
      <circle r="17" fill="none" stroke="#FFFFFF" stroke-opacity="0.55" stroke-width="2" />
      <text x="0" y="6" text-anchor="middle" font-family="Figtree, sans-serif" font-size="17" font-weight="800" fill="#13203B">F</text>
    </g>

    <!-- flèche de route -->
    <path d="M58 30 l22 -14 l-4 12 l12 4z" fill="#FFFFFF" opacity="0.9" />
    <path d="M58 30 l22 -14 l-4 12z" fill="#BFD4FF" />
  </svg>
</template>
