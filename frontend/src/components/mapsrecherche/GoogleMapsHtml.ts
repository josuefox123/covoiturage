/**
 * ==============================================================
 * GoogleMapsHtml.ts — Template HTML de la carte Google Maps (WebView)
 * ==============================================================
 *
 * Carte du choix d'un lieu. Le lieu visé est toujours au centre (épingle
 * dessinée par l'application par-dessus la carte).
 *
 * Messages reçus (window.handleMessage) :
 *   setView { lat, lon, zoom }        centrer la carte
 *   contexte { mode, depart, arrivee, vehicule }
 *                                     l'autre extrémité du trajet (et le véhicule du conducteur)
 *   cadrer { lat, lon }               centrer sur le lieu en gardant l'autre extrémité visible
 *   itineraire { lat, lon }           tracer la route entre le lieu visé et l'autre extrémité
 *   effacerItineraire
 *   setUserMarker, previewLocation, clearPreview, zoomIn, zoomOut
 *
 * Messages envoyés :
 *   ready
 *   debutGlisse                       le doigt commence à déplacer la carte
 *   centerChanged { lat, lon, parUtilisateur }
 *   itineraire { distance, duree } | { echec: true }
 */

import { SCRIPT_VEHICULE } from '../carte/vehiculeCarte';

export const getGoogleMapsHtml = (defaultLat: number, defaultLon: number): string => `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no"/>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body, html, #map { width: 100%; height: 100%; background: #EEF1EC; }
  </style>
</head>
<body>
  <div id="map"></div>
  <script>
${SCRIPT_VEHICULE}

    var map, userMarker, previewMarker, moveTimeout;

    // Geste du doigt sur la carte : seul un geste qui a fait bouger la carte change
    // le lieu choisi. Un déplacement commandé par l'application (lieu choisi dans la
    // liste) ou un redimensionnement (ouverture du clavier) ne le change pas.
    var gesteUtilisateur = false, carteBougee = false, doigtsPoses = 0, finGesteTimer;
    document.addEventListener('touchstart', function (e) {
      clearTimeout(finGesteTimer);
      gesteUtilisateur = true;
      carteBougee = false;
      doigtsPoses = e.touches ? e.touches.length : 1;
    }, true);
    function finToucher(e) {
      doigtsPoses = e.touches ? e.touches.length : 0;
      if (doigtsPoses > 0) return;
      // Simple appui sans mouvement : ce n'était pas un déplacement de la carte
      finGesteTimer = setTimeout(function () {
        if (!carteBougee) gesteUtilisateur = false;
      }, 700);
    }
    document.addEventListener('touchend', finToucher, true);
    document.addEventListener('touchcancel', finToucher, true);
    function mouvement() { if (gesteUtilisateur) carteBougee = true; }
    function commandeApplication() { gesteUtilisateur = false; carteBougee = false; }

    function envoyer(msg) {
      if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(msg));
    }

    // ── Trajet : l'autre extrémité, le véhicule et la route ──
    var contexte = null;          // { mode, depart, arrivee, vehicule }
    var marqueurAutre = null;     // départ (véhicule ou pastille) ou arrivée (drapeau)
    var routeFond = null, routeTrait = null, routePointillee = false, versionRoute = 0, service = null;

    function autreExtremite() {
      if (!contexte) return null;
      if (contexte.mode === 'arrivee' && contexte.depart) return { lat: contexte.depart.lat, lng: contexte.depart.lon, role: 'depart' };
      if (contexte.mode === 'depart' && contexte.arrivee) return { lat: contexte.arrivee.lat, lng: contexte.arrivee.lon, role: 'arrivee' };
      return null;
    }

    function iconeAutre(cap) {
      var autre = autreExtremite();
      if (!autre) return null;
      if (autre.role === 'depart' && contexte.vehicule) {
        return zemyIconeVehicule(contexte.vehicule.type, zemyCouleurVehicule(contexte.vehicule.couleur), cap || 0, 46);
      }
      return zemyIconeLieu(autre.role);
    }

    function dessinerContexte() {
      if (marqueurAutre) { marqueurAutre.setMap(null); marqueurAutre = null; }
      effacerRoute();
      var autre = autreExtremite();
      if (!autre) return;
      marqueurAutre = new google.maps.Marker({
        position: { lat: autre.lat, lng: autre.lng },
        map: map,
        icon: iconeAutre(0),
        zIndex: 300,
        clickable: false
      });
    }

    function effacerRoute() {
      versionRoute++;
      if (routeFond) { routeFond.setMap(null); routeFond = null; }
      if (routeTrait) { routeTrait.setMap(null); routeTrait = null; }
    }

    // Pointillés : pas de route trouvée, simple ligne droite entre les deux lieux
    function tirets(opacite) {
      return [{ icon: { path: 'M 0,-1 0,1', strokeOpacity: opacite, strokeColor: '#2563EB', scale: 3 }, offset: '0', repeat: '14px' }];
    }

    function dessinerChemin(chemin, pointille) {
      if (routeFond) routeFond.setMap(null);
      if (routeTrait) routeTrait.setMap(null);
      routePointillee = pointille;
      routeFond = new google.maps.Polyline({
        path: chemin, map: map, clickable: false, zIndex: 1,
        strokeColor: '#FFFFFF', strokeOpacity: pointille ? 0 : 1, strokeWeight: 9
      });
      routeTrait = new google.maps.Polyline({
        path: chemin, map: map, clickable: false, zIndex: 2,
        strokeColor: '#2563EB', strokeOpacity: pointille ? 0 : 1, strokeWeight: 5,
        icons: pointille ? tirets(1) : []
      });
    }

    // Pendant que le doigt déplace la carte, l'ancienne route s'efface à moitié
    function attenuerRoute(oui) {
      var o = oui ? 0.35 : 1;
      if (routeTrait) routeTrait.setOptions(routePointillee ? { icons: tirets(o) } : { strokeOpacity: o });
      if (routeFond && !routePointillee) routeFond.setOptions({ strokeOpacity: o });
    }

    function tracerItineraire(lat, lon) {
      var autre = autreExtremite();
      if (!autre) return;
      var ici = { lat: lat, lng: lon };
      var origine = autre.role === 'depart' ? { lat: autre.lat, lng: autre.lng } : ici;
      var destination = autre.role === 'depart' ? ici : { lat: autre.lat, lng: autre.lng };
      var version = ++versionRoute;
      if (!service) service = new google.maps.DirectionsService();
      service.route({ origin: origine, destination: destination, travelMode: google.maps.TravelMode.DRIVING }, function (rep, statut) {
        if (version !== versionRoute) return; // un autre lieu a été visé entre-temps
        if (statut === 'OK' && rep.routes && rep.routes[0]) {
          var r = rep.routes[0];
          var chemin = r.overview_path || [];
          dessinerChemin(chemin, false);
          if (autre.role === 'depart' && marqueurAutre) marqueurAutre.setIcon(iconeAutre(zemyCapDebut(chemin)));
          var leg = r.legs && r.legs[0];
          envoyer({ type: 'itineraire', distance: leg && leg.distance ? leg.distance.text : '', duree: leg && leg.duration ? leg.duration.text : '' });
        } else {
          dessinerChemin([origine, destination], true);
          if (autre.role === 'depart' && marqueurAutre) marqueurAutre.setIcon(iconeAutre(zemyCap(origine, destination)));
          envoyer({ type: 'itineraire', echec: true });
        }
      });
    }

    // Centre sur le lieu visé et dézoome juste assez pour voir l'autre extrémité
    function cadrer(lat, lon, masqueHaut, masqueBas) {
      commandeApplication();
      var autre = autreExtremite();
      if (!autre) {
        map.panTo({ lat: lat, lng: lon });
        map.setZoom(16);
        return;
      }
      // Zoom le plus fort qui garde l'autre extrémité dans la partie visible de la carte
      // (ni sous la recherche en haut, ni sous le panneau du bas), le lieu visé restant au centre
      var div = map.getDiv();
      var H = div.clientHeight, W = div.clientWidth;
      var visibleHaut = Math.max(0, masqueHaut || 0) + 30;
      var visibleBas = H - Math.max(0, masqueBas || 0) - 26;
      var dispoX = Math.max(40, W / 2 - 46);
      var dispoY = Math.max(40, autre.lat > lat ? H / 2 - visibleHaut : visibleBas - H / 2);
      function yMonde(la) { var s = Math.sin(la * Math.PI / 180); return 128 - 256 * Math.log((1 + s) / (1 - s)) / (4 * Math.PI); }
      var dx = Math.abs(lon - autre.lng) * 256 / 360;
      var dy = Math.abs(yMonde(lat) - yMonde(autre.lat));
      var z = Math.min(
        dx > 0 ? Math.log(dispoX / dx) / Math.LN2 : 16,
        dy > 0 ? Math.log(dispoY / dy) / Math.LN2 : 16
      );
      map.setZoom(Math.max(4, Math.min(16, Math.floor(z))));
      map.setCenter({ lat: lat, lng: lon });
    }

    function initMap() {
      map = new google.maps.Map(document.getElementById('map'), {
        center: { lat: ${defaultLat}, lng: ${defaultLon} },
        zoom: 13,
        disableDefaultUI: true,
        gestureHandling: 'greedy',
        clickableIcons: false,
        mapTypeId: 'roadmap',
        backgroundColor: '#EEF1EC',
        styles: [
          { elementType: 'geometry', stylers: [{ color: '#ECEEE7' }] },
          { elementType: 'labels.text.fill', stylers: [{ color: '#5B6472' }] },
          { elementType: 'labels.text.stroke', stylers: [{ color: '#FFFFFF' }, { weight: 3 }] },
          { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#FFFFFF' }] },
          { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#D9DCD2' }] },
          { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#FBE7BD' }] },
          { featureType: 'road.highway', elementType: 'geometry.stroke', stylers: [{ color: '#EFCF92' }] },
          { featureType: 'road.local', elementType: 'labels.text.fill', stylers: [{ color: '#8A93A0' }] },
          { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#C7DCEC' }] },
          { featureType: 'poi', elementType: 'geometry', stylers: [{ color: '#E3E6DC' }] },
          { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: '#D9E8CF' }] },
          { featureType: 'poi', elementType: 'labels.icon', stylers: [{ saturation: -60 }, { lightness: 15 }] },
          { featureType: 'poi.business', stylers: [{ visibility: 'off' }] },
          { featureType: 'transit', elementType: 'labels.icon', stylers: [{ visibility: 'off' }] }
        ]
      });

      map.addListener('center_changed', mouvement);
      map.addListener('zoom_changed', mouvement);

      map.addListener('dragstart', function() {
        clearTimeout(moveTimeout);
        attenuerRoute(true);
        envoyer({ type: 'debutGlisse' });
      });

      map.addListener('idle', function() {
        clearTimeout(moveTimeout);
        moveTimeout = setTimeout(function() {
          var c = map.getCenter();
          var parUtilisateur = gesteUtilisateur && carteBougee;
          if (doigtsPoses === 0) { gesteUtilisateur = false; carteBougee = false; }
          if (!parUtilisateur) attenuerRoute(false);
          envoyer({ type: 'centerChanged', lat: c.lat(), lon: c.lng(), parUtilisateur: parUtilisateur });
        }, 120);
      });

      envoyer({ type: 'ready' });
    }

    window.handleMessage = function(msg) {
      if (!map) return;
      if (msg.type === 'setView') {
        commandeApplication();
        map.panTo({ lat: msg.lat, lng: msg.lon });
        if (msg.zoom) map.setZoom(msg.zoom);
      } else if (msg.type === 'contexte') {
        contexte = msg;
        dessinerContexte();
      } else if (msg.type === 'cadrer') {
        cadrer(msg.lat, msg.lon, msg.haut, msg.bas);
      } else if (msg.type === 'itineraire') {
        tracerItineraire(msg.lat, msg.lon);
      } else if (msg.type === 'effacerItineraire') {
        effacerRoute();
      } else if (msg.type === 'previewLocation') {
        var pos = { lat: msg.lat, lng: msg.lon };
        if (previewMarker) {
          previewMarker.setPosition(pos);
        } else {
          previewMarker = new google.maps.Marker({
            position: pos, map: map,
            icon: {
              path: google.maps.SymbolPath.CIRCLE,
              scale: 11, fillColor: '#FFAA00', fillOpacity: 0.9,
              strokeColor: 'white', strokeWeight: 2.5
            },
            animation: google.maps.Animation.DROP,
            zIndex: 150
          });
        }
        commandeApplication();
        map.panTo(pos);
      } else if (msg.type === 'clearPreview') {
        if (previewMarker) { previewMarker.setMap(null); previewMarker = null; }
      } else if (msg.type === 'setUserMarker') {
        var uPos = { lat: msg.lat, lng: msg.lon };
        if (userMarker) { userMarker.setPosition(uPos); }
        else {
          userMarker = new google.maps.Marker({
            position: uPos, map: map,
            icon: {
              path: google.maps.SymbolPath.CIRCLE,
              scale: 8, fillColor: '#1A73E8', fillOpacity: 1,
              strokeColor: '#FFFFFF', strokeWeight: 2.5
            },
            zIndex: 200
          });
        }
      } else if (msg.type === 'zoomIn') { commandeApplication(); map.setZoom(map.getZoom() + 1); }
      else if (msg.type === 'zoomOut') { commandeApplication(); map.setZoom(map.getZoom() - 1); }
    };
  </script>
  <script async defer
    src="https://maps.googleapis.com/maps/api/js?key=AIzaSyDeQDN8_mfUVNcb37Tg1FsiMaBoCuYOgrc&callback=initMap">
  </script>
</body>
</html>
`;
