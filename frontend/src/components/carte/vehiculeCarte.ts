/**
 * ==============================================================
 * vehiculeCarte.ts — Le véhicule du conducteur dessiné sur les cartes
 * ==============================================================
 *
 * Les cartes de l'application sont des pages Google Maps dans une WebView.
 * SCRIPT_VEHICULE est du JavaScript (ES5) à insérer dans ces pages : il dessine
 * le véhicule vu du dessus (voiture, moto ou tricycle), dans la couleur saisie
 * par le conducteur (« Gris métallisé », « rouge », « #1E3A8A »...), tourné
 * dans le sens de la route.
 *
 * Fonctions disponibles dans la page :
 *   zemyCouleurVehicule(texte)            -> '#RRGGBB' (bleu Zemy si inconnue)
 *   zemySvgVehicule(type, couleur, cap)   -> balise <svg> 48 x 48, avant vers le haut
 *   zemyIconeVehicule(type, couleur, cap, taille) -> icône google.maps.Marker
 *   zemyIconeLieu('depart' | 'arrivee' | 'etape', taille) -> icône google.maps.Marker
 *   zemyCap(a, b)                         -> cap en degrés de a vers b ({lat, lng})
 */

export type TypeVehicule = 'voiture' | 'moto' | 'tricycle';

export interface VehiculeCarte {
  type: TypeVehicule;
  /** Couleur telle que saisie par le conducteur */
  couleur: string;
}

/** Type de véhicule connu (voiture par défaut). */
export function typeVehicule(valeur?: string | null): TypeVehicule {
  const t = String(valeur || '').toLowerCase();
  if (t === 'moto') return 'moto';
  if (t === 'tricycle') return 'tricycle';
  return 'voiture';
}

/** Véhicule à dessiner à partir d'un véhicule de l'API ({ vehicle_type, color }). */
export function vehiculeCarte(vehicule?: { vehicle_type?: string | null; color?: string | null } | null): VehiculeCarte | null {
  if (!vehicule) return null;
  return { type: typeVehicule(vehicule.vehicle_type), couleur: String(vehicule.color || '') };
}

export const SCRIPT_VEHICULE = String.raw`
    var ZEMY_BLEU = '#2563EB';
    var ZEMY_COULEURS = [
      ['bleu marine', '#1E3A8A'], ['bleu nuit', '#1E293B'], ['bleu ciel', '#38BDF8'], ['bleu clair', '#60A5FA'],
      ['bleu fonce', '#1E40AF'], ['bleu roi', '#1D4ED8'], ['bleu metal', '#3B5B8C'], ['marine', '#1E3A8A'],
      ['gris fonce', '#4B5563'], ['gris clair', '#D1D5DB'], ['gris metal', '#A3ADB8'], ['gris souris', '#8A8F98'],
      ['vert fonce', '#166534'], ['vert clair', '#4ADE80'], ['vert olive', '#6B7A2E'],
      ['rouge fonce', '#991B1B'], ['jaune moutarde', '#CA9A1B'],
      ['anthracite', '#374151'], ['argent', '#C3CAD3'], ['silver', '#C3CAD3'], ['metal', '#B4BCC6'],
      ['gris', '#9CA3AF'], ['grey', '#9CA3AF'], ['gray', '#9CA3AF'],
      ['blanc', '#F8FAFC'], ['white', '#F8FAFC'], ['ivoire', '#FFFBEB'], ['creme', '#F3E9D2'],
      ['beige', '#E2D1A8'], ['champagne', '#E6D5AE'], ['sable', '#D6C08E'],
      ['noir', '#111827'], ['black', '#111827'],
      ['bordeaux', '#7F1D1D'], ['grenat', '#881337'], ['rouge', '#DC2626'], ['red', '#DC2626'],
      ['turquoise', '#14B8A6'], ['bleu', '#2563EB'], ['blue', '#2563EB'],
      ['kaki', '#7C7A4E'], ['olive', '#6B7A2E'], ['vert', '#16A34A'], ['green', '#16A34A'],
      ['jaune', '#FACC15'], ['yellow', '#FACC15'], ['dore', '#C9A227'], ['or', '#C9A227'], ['gold', '#C9A227'],
      ['orange', '#F97316'],
      ['marron', '#7C2D12'], ['brun', '#78350F'], ['chocolat', '#5B3A1E'], ['bronze', '#8C6239'], ['cuivre', '#B4643C'],
      ['violet', '#7C3AED'], ['mauve', '#A78BFA'], ['rose', '#EC4899'], ['pink', '#EC4899']
    ];
    var ZEMY_FORMES = {
      blanche: 'blanc', grise: 'gris', noire: 'noir', verte: 'vert', doree: 'dore', argentee: 'argent', argente: 'argent',
      metallise: 'metal', metallisee: 'metal', metallique: 'metal', metalise: 'metal', foncee: 'fonce', claire: 'clair',
      violette: 'violet', brune: 'brun', marrons: 'marron', rouges: 'rouge', bleue: 'bleu', bleus: 'bleu', bleues: 'bleu'
    };

    function zemyCouleurVehicule(texte) {
      var t = String(texte || '').toLowerCase().trim();
      if (/^#?[0-9a-f]{6}$/.test(t)) return t.charAt(0) === '#' ? t.toUpperCase() : ('#' + t).toUpperCase();
      try { t = t.normalize('NFD').replace(/[̀-ͯ]/g, ''); } catch (e) {}
      var mots = t.replace(/[^a-z0-9]+/g, ' ').trim().split(' ').map(function (m) { return ZEMY_FORMES[m] || m; });
      var phrase = ' ' + mots.join(' ') + ' ';
      for (var i = 0; i < ZEMY_COULEURS.length; i++) {
        if (phrase.indexOf(' ' + ZEMY_COULEURS[i][0] + ' ') !== -1) return ZEMY_COULEURS[i][1];
      }
      return ZEMY_BLEU;
    }

    function zemyRgb(hex) {
      var h = hex.replace('#', '');
      return [parseInt(h.substr(0, 2), 16), parseInt(h.substr(2, 2), 16), parseInt(h.substr(4, 2), 16)];
    }
    function zemyMelange(hex, versHex, k) {
      var a = zemyRgb(hex), b = zemyRgb(versHex);
      var r = a.map(function (v, i) { return Math.round(v + (b[i] - v) * k); });
      return '#' + r.map(function (v) { var s = v.toString(16); return s.length < 2 ? '0' + s : s; }).join('');
    }
    function zemyLuminance(hex) {
      var c = zemyRgb(hex);
      return (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255;
    }

    // Peinture, contour et toit (nuance) d'une couleur de carrosserie
    function zemyTeintes(couleur) {
      var c = couleur || ZEMY_BLEU;
      var l = zemyLuminance(c);
      return {
        c: c,
        k: l > 0.8 ? '#94A3B8' : zemyMelange(c, '#000000', 0.45),
        t: l > 0.8 ? '#E2E8F0' : (l < 0.12 ? '#374151' : zemyMelange(c, '#000000', 0.16))
      };
    }

    function zemyDessinVehicule(type, couleur) {
      var p = zemyTeintes(couleur);
      if (type === 'moto') {
        return ''
          + '<ellipse cx="25" cy="26" rx="8.5" ry="20" fill="#0F172A" opacity=".2"/>'
          + '<rect x="22" y="2" width="4" height="9" rx="2" fill="#1F2937"/>'
          + '<rect x="22" y="37" width="4" height="9.5" rx="2" fill="#1F2937"/>'
          + '<rect x="19.6" y="28.6" width="8.8" height="11.6" rx="3.4" fill="' + p.c + '" stroke="' + p.k + '" stroke-width="1"/>'
          + '<path d="M18.4 12 Q24 7.2 29.6 12 L28.8 23 Q24 24.6 19.2 23 Z" fill="' + p.c + '" stroke="' + p.k + '" stroke-width="1" stroke-linejoin="round"/>'
          + '<path d="M21 11.4 Q24 9.6 27 11.4" stroke="#FFFFFF" stroke-opacity=".45" stroke-width="1" fill="none"/>'
          + '<rect x="13" y="12.4" width="22" height="2.2" rx="1.1" fill="#334155"/>'
          + '<circle cx="13.2" cy="11" r="1.5" fill="#94A3B8"/><circle cx="34.8" cy="11" r="1.5" fill="#94A3B8"/>'
          + '<path d="M19.4 25.6 L15.4 14.2 M28.6 25.6 L32.6 14.2" stroke="#475569" stroke-width="2.2" stroke-linecap="round"/>'
          + '<ellipse cx="24" cy="27.2" rx="6.4" ry="4.3" fill="#475569"/>'
          + '<circle cx="24" cy="24.8" r="3.9" fill="#0F172A"/>'
          + '<path d="M21.6 23.3 Q24 21.6 26.4 23.3" stroke="#FFFFFF" stroke-opacity=".6" stroke-width="1" fill="none" stroke-linecap="round"/>';
      }
      if (type === 'tricycle') {
        return ''
          + '<ellipse cx="25" cy="27" rx="13" ry="19" fill="#0F172A" opacity=".22"/>'
          + '<rect x="21.9" y="3" width="4.2" height="8.5" rx="2" fill="#1F2937"/>'
          + '<rect x="10.2" y="30.5" width="4.4" height="10.5" rx="2" fill="#1F2937"/>'
          + '<rect x="33.4" y="30.5" width="4.4" height="10.5" rx="2" fill="#1F2937"/>'
          + '<path d="M19.4 9.6 Q24 6.8 28.6 9.6 L33 18.4 L33.6 40.6 Q24 43.6 14.4 40.6 L15 18.4 Z" fill="' + p.c + '" stroke="' + p.k + '" stroke-width="1.2" stroke-linejoin="round"/>'
          + '<path d="M19.8 12.4 Q24 10.6 28.2 12.4 L30.2 17 Q24 15.6 17.8 17 Z" fill="#1E293B"/>'
          + '<rect x="17.4" y="19.4" width="13.2" height="19" rx="3" fill="' + p.t + '"/>'
          + '<path d="M17.4 25.6 H30.6 M17.4 31.8 H30.6" stroke="' + p.k + '" stroke-opacity=".45" stroke-width=".8"/>'
          + '<path d="M20.4 9.9 Q24 8.2 27.6 9.9" stroke="#FFFFFF" stroke-opacity=".35" stroke-width="1" fill="none"/>';
      }
      return ''
        + '<ellipse cx="25" cy="26" rx="11" ry="20" fill="#0F172A" opacity=".22"/>'
        + '<rect x="11.6" y="16.6" width="4" height="3" rx="1.3" fill="' + p.c + '" stroke="' + p.k + '" stroke-width=".8"/>'
        + '<rect x="32.4" y="16.6" width="4" height="3" rx="1.3" fill="' + p.c + '" stroke="' + p.k + '" stroke-width=".8"/>'
        + '<rect x="14.5" y="4.5" width="19" height="39" rx="7.5" fill="' + p.c + '" stroke="' + p.k + '" stroke-width="1.2"/>'
        + '<rect x="16.2" y="5.8" width="4.2" height="1.8" rx=".9" fill="#FEF9C3"/><rect x="27.6" y="5.8" width="4.2" height="1.8" rx=".9" fill="#FEF9C3"/>'
        + '<path d="M17.2 16.2 Q24 13.2 30.8 16.2 L29.4 21.4 Q24 20.2 18.6 21.4 Z" fill="#1E293B"/>'
        + '<rect x="18.6" y="21.8" width="10.8" height="11.6" rx="2.4" fill="' + p.t + '"/>'
        + '<path d="M18.6 34 Q24 35.2 29.4 34 L30.2 38.2 Q24 39.8 17.8 38.2 Z" fill="#1E293B"/>'
        + '<rect x="16.4" y="41.4" width="3.8" height="1.4" rx=".7" fill="#EF4444"/><rect x="27.8" y="41.4" width="3.8" height="1.4" rx=".7" fill="#EF4444"/>'
        + '<path d="M17 9.6 Q24 7.6 31 9.6" stroke="#FFFFFF" stroke-opacity=".35" stroke-width="1" fill="none"/>';
    }

    function zemySvgVehicule(type, couleur, cap, taille) {
      var s = taille || 48;
      return '<svg xmlns="http://www.w3.org/2000/svg" width="' + s + '" height="' + s + '" viewBox="0 0 48 48">'
        + '<g transform="rotate(' + Math.round(cap || 0) + ' 24 24)">' + zemyDessinVehicule(type, couleur) + '</g></svg>';
    }

    function zemyIconeVehicule(type, couleur, cap, taille) {
      var s = taille || 46;
      return {
        url: 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(zemySvgVehicule(type, couleur, cap, s)),
        scaledSize: new google.maps.Size(s, s),
        anchor: new google.maps.Point(s / 2, s / 2)
      };
    }

    // Repères de lieu : départ (pastille verte), arrivée (épingle rouge à drapeau), étape (pastille ambre)
    function zemyIconeLieu(role, taille) {
      var svg, s;
      if (role === 'arrivee') {
        s = taille || 40;
        svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + s + '" height="' + Math.round(s * 1.2) + '" viewBox="0 0 40 48">'
          + '<ellipse cx="20" cy="45.5" rx="5" ry="1.8" fill="#0F172A" opacity=".25"/>'
          + '<path d="M20 45 C20 45 6 30.5 6 19.5 A14 14 0 0 1 34 19.5 C34 30.5 20 45 20 45 Z" fill="#EF4444" stroke="#FFFFFF" stroke-width="2.5"/>'
          + '<path d="M15.5 26.5 V12.5 M15.5 13 H25.5 L23 16.5 L25.5 20 H15.5" stroke="#FFFFFF" stroke-width="2.2" fill="#FFFFFF" stroke-linejoin="round" stroke-linecap="round"/>'
          + '</svg>';
        return {
          url: 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(svg),
          scaledSize: new google.maps.Size(s, Math.round(s * 1.2)),
          anchor: new google.maps.Point(s / 2, Math.round(s * 1.2) - 2)
        };
      }
      s = taille || 30;
      var c = role === 'etape' ? '#F59E0B' : '#10B981';
      svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + s + '" height="' + s + '" viewBox="0 0 30 30">'
        + '<circle cx="15" cy="15" r="14" fill="' + c + '" opacity=".22"/>'
        + '<circle cx="15" cy="15" r="9" fill="' + c + '" stroke="#FFFFFF" stroke-width="3"/>'
        + '<circle cx="15" cy="15" r="3" fill="#FFFFFF"/>'
        + '</svg>';
      return {
        url: 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(svg),
        scaledSize: new google.maps.Size(s, s),
        anchor: new google.maps.Point(s / 2, s / 2)
      };
    }

    function zemyLat(p) { return typeof p.lat === 'function' ? p.lat() : p.lat; }
    function zemyLng(p) { return typeof p.lng === 'function' ? p.lng() : p.lng; }

    function zemyCap(a, b) {
      if (!a || !b) return 0;
      var la1 = zemyLat(a) * Math.PI / 180, la2 = zemyLat(b) * Math.PI / 180;
      var dLon = (zemyLng(b) - zemyLng(a)) * Math.PI / 180;
      var y = Math.sin(dLon) * Math.cos(la2);
      var x = Math.cos(la1) * Math.sin(la2) - Math.sin(la1) * Math.cos(la2) * Math.cos(dLon);
      return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
    }

    function zemyDistance(a, b) {
      var dLat = (zemyLat(b) - zemyLat(a)) * 111000;
      var dLng = (zemyLng(b) - zemyLng(a)) * 111000 * Math.cos(zemyLat(a) * Math.PI / 180);
      return Math.sqrt(dLat * dLat + dLng * dLng);
    }

    // Sens général du départ d'un tracé : vers le point situé à ~8 % du parcours
    // (entre 120 m et 1,5 km), pour suivre la route telle qu'on la voit sur la carte
    // plutôt que le premier virage.
    function zemyCapDebut(chemin) {
      if (!chemin || chemin.length < 2) return 0;
      var total = 0, i;
      for (i = 1; i < chemin.length; i++) total += zemyDistance(chemin[i - 1], chemin[i]);
      var cible = Math.max(120, Math.min(1500, total * 0.08)), parcouru = 0;
      for (i = 1; i < chemin.length; i++) {
        parcouru += zemyDistance(chemin[i - 1], chemin[i]);
        if (parcouru >= cible) return zemyCap(chemin[0], chemin[i]);
      }
      return zemyCap(chemin[0], chemin[chemin.length - 1]);
    }
`;
