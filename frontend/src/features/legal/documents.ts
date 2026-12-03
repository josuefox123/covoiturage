/**
 * ==============================================================
 * Fichier : documents.ts
 *
 * Description :
 * Textes légaux de Zemy : conditions générales d'utilisation (CGU) et
 * politique de confidentialité. Source unique : l'application les affiche,
 * et le site public (dashboard/public/conditions et /confidentialite) est
 * généré à partir de ce fichier par dashboard/scripts/pages-legales.mjs.
 *
 * Les CGU reprennent mot pour mot le document officiel de SinusTic SARL
 * (« Conditions Générales d'Utilisation (CGU) — Zemy », décembre 2026).
 *
 * Changer une VERSION (date d'entrée en vigueur, AAAA-MM-JJ) redemande
 * l'acceptation à tous les utilisateurs au prochain lancement de l'app.
 * Mettre aussi à jour VERSIONS_EN_VIGUEUR du serveur
 * (backend/api/models/juridique.py), qui sert au suivi du dashboard.
 *
 * Fichier sans import ni syntaxe TypeScript non effaçable : il est aussi lu
 * directement par Node pour générer les pages du site.
 *
 * Projet : Zemy
 * ==============================================================
 */

/** Société qui exploite Zemy. */
export const EDITEUR = {
  nomService: 'Zemy',
  raisonSociale: 'SinusTic SARL',
  rccm: 'RB/ABC/22 B 6063',
  ifu: '3202223156448',
  adresse: 'Villa BCEAO, Cité Houéyiho, Cotonou, République du Bénin',
  site: 'www.zemy.com',
  email: 'zemy@sinustic.com',
  telephone: '+229 01 54 14 32 75',
  horaires: 'du lundi au vendredi, de 9 h à 18 h',
};

export type DocumentId = 'cgu' | 'confidentialite';

/** Élément de liste : texte simple, ou intitulé en gras suivi d'un texte (et d'une sous-liste). */
export type Element = string | { gras: string; texte?: string; sous?: Element[] };

/** Paragraphe, sous-titre, liste à puces, ou encadré mis en avant. */
export type Bloc = string | { sousTitre: string } | { liste: Element[] } | { encadre: string };

export interface Section {
  titre: string;
  blocs: Bloc[];
}

export interface DocumentLegal {
  id: DocumentId;
  titre: string;
  titreCourt: string;
  /** Date d'entrée en vigueur au format AAAA-MM-JJ : sert de numéro de version. */
  version: string;
  dateEffet: string;
  /** Les points clés, montrés avant le texte complet et sur l'écran d'acceptation. */
  essentiel: string[];
  sections: Section[];
}

const identiteEditeur: Element[] = [
  { gras: 'Éditeur', texte: `${EDITEUR.raisonSociale} (RCCM ${EDITEUR.rccm} • IFU ${EDITEUR.ifu})` },
  { gras: 'Siège social', texte: EDITEUR.adresse },
  { gras: 'Plateforme', texte: `Application mobile ${EDITEUR.nomService} & ${EDITEUR.site}` },
  { gras: 'Support client', texte: `${EDITEUR.email} | ${EDITEUR.telephone}` },
];

// ---------------------------------------------------------------------------
// Conditions générales d'utilisation (texte officiel, décembre 2026)
// ---------------------------------------------------------------------------

export const CGU: DocumentLegal = {
  id: 'cgu',
  titre: "Conditions générales d'utilisation",
  titreCourt: "Conditions d'utilisation",
  version: '2026-12-03',
  dateEffet: '3 décembre 2026',
  essentiel: [
    "Zemy, édité par SinusTic SARL, met en relation conducteurs, passagers et expéditeurs de colis. Zemy n'est ni transporteur, ni assureur.",
    "Le compte est réservé aux personnes de 18 ans ou plus, avec un seul compte par personne et des informations exactes.",
    "Une pièce d'identité et une photo réelle sont demandées à tous ; les conducteurs fournissent aussi permis, carte grise et assurance.",
    "Chaque personne, y compris un enfant, occupe une place entière. Vous êtes responsable des personnes pour qui vous réservez.",
    "Le paiement se fait en ligne par Mobile Money. Le prix affiché inclut les frais de service ; le conducteur reçoit 100 % du montant qu'il a fixé.",
    "Annulation plus d'une heure avant le départ : remboursement intégral. Moins d'une heure avant, ou absence : pas de remboursement, sauf force majeure ou faute du conducteur.",
  ],
  sections: [
    {
      titre: 'Informations légales',
      blocs: [{ liste: identiteEditeur }],
    },
    {
      titre: '1. Objet et éditeur de la plateforme',
      blocs: [
        `La plateforme Zemy (application mobile et site web ${EDITEUR.site}) est éditée par la société SinusTic SARL, enregistrée au Registre du Commerce et du Crédit Mobilier sous le numéro RCCM ${EDITEUR.rccm}, numéro IFU ${EDITEUR.ifu}, dont le siège social est situé à la Villa BCEAO, Cité Houéyiho, Cotonou, République du Bénin (ci-après « SinusTic » ou « Zemy »).`,
        'Zemy est une plateforme technologique de mise en relation permettant :',
        {
          liste: [
            { gras: 'Le covoiturage', texte: 'entre particuliers, en voiture ou à moto ;' },
            { gras: 'Le cotransportage de colis', texte: 'confiés à un conducteur effectuant déjà un trajet en voiture.' },
          ],
        },
        "En créant un compte et en cochant la case d'acceptation lors de votre inscription, vous acceptez expressément et sans réserve les présentes Conditions Générales d'Utilisation (CGU). Si vous refusez ces conditions, vous ne pourrez pas utiliser nos services.",
      ],
    },
    {
      titre: '2. Définitions',
      blocs: [
        {
          liste: [
            { gras: 'Utilisateur', texte: 'Toute personne physique majeure inscrite sur la plateforme Zemy.' },
            { gras: 'Conducteur', texte: 'Utilisateur proposant un trajet en voiture ou à moto sur la plateforme.' },
            { gras: 'Passager', texte: "Utilisateur réservant une ou plusieurs places, ou personne physique voyageant dans le cadre d'une réservation effectuée via Zemy." },
            { gras: 'Expéditeur', texte: 'Utilisateur confiant un colis à un Conducteur (en voiture) pour livraison.' },
            { gras: 'Destinataire', texte: "Personne désignée par l'Expéditeur pour réceptionner le colis à l'arrivée." },
            { gras: 'Trajet', texte: 'Déplacement partagé (voiture ou moto) ou transport de colis effectué moyennant une participation financière.' },
          ],
        },
      ],
    },
    {
      titre: '3. Inscription, Compte Utilisateur et Réservations pour des tiers',
      blocs: [
        {
          liste: [
            { gras: 'Âge minimum', texte: "La création d'un compte Zemy est strictement réservée aux personnes physiques âgées d'au moins 18 ans et juridiquement capables." },
            { gras: 'Exactitude des informations', texte: "Chaque Utilisateur ne peut détenir qu'un seul compte personnel et s'engage à fournir des informations exactes, complètes et à jour (nom, prénom, numéro de téléphone, adresse email). Toute information fausse, frauduleuse ou usurpation d'identité entraîne la suspension ou la suppression immédiate du compte." },
            { gras: 'Réservation pour plusieurs passagers (accompagnants)', texte: "Un Utilisateur majeur et vérifié peut réserver plusieurs places sur un même trajet pour voyager avec des proches (famille, amis, enfants mineurs). Chaque personne — y compris un enfant — occupe une place entière. Les accompagnants n'ont pas l'obligation de posséder un compte Zemy, mais voyagent sous l'entière responsabilité du titulaire du compte." },
            { gras: 'Réservation pour un tiers sans voyager soi-même', texte: "Un Utilisateur majeur et vérifié peut réserver une ou plusieurs places pour un tiers sans participer lui-même au trajet. Dans ce cas, il doit obligatoirement indiquer dans l'application qu'il ne fait pas partie du voyage et renseigner les informations du voyageur (nom, prénom, numéro de téléphone) ainsi que son lien avec celui-ci. Le titulaire du compte demeure seul responsable du paiement, de l'exactitude des informations transmises, de la ponctualité et du respect des présentes CGU par le(s) bénéficiaire(s) de la réservation." },
          ],
        },
      ],
    },
    {
      titre: "4. Vérification d'Identité et Sécurité",
      blocs: [
        'Afin de garantir un environnement fiable et sécurisé, Zemy exige :',
        {
          liste: [
            { gras: 'Pour tous les Utilisateurs', texte: "Une pièce d'identité officielle en cours de validité et une photo réelle ;" },
            { gras: 'Pour les Conducteurs (voiture et moto)', texte: "Un permis de conduire en cours de validité correspondant à la catégorie du véhicule utilisé, ainsi que les informations et justificatifs du véhicule (carte grise et attestation d'assurance valide)." },
          ],
        },
        "Toute tentative de fraude documentaire entraînera le bannissement immédiat et définitif du compte.",
      ],
    },
    {
      titre: '5. Obligations liées au Covoiturage (Voitures et Motos)',
      blocs: [
        { sousTitre: '5.1 Obligations du Conducteur' },
        "Le Conducteur s'engage à :",
        {
          liste: [
            "Être titulaire d'un permis de conduire valide et disposer d'une assurance véhicule en cours de validité couvrant les passagers ;",
            'Présenter un véhicule (voiture ou moto) en bon état de fonctionnement et conforme aux normes de sécurité ;',
            'Respecter scrupuleusement le code de la route et conduire avec prudence ;',
            'Être ponctuel et se rendre au point de départ convenu ;',
            "Ne pas publier de trajets dans un but lucratif professionnel (sauf s'il est enregistré et validé comme tel par Zemy) : la participation financière ne doit couvrir que le partage des frais ;",
            { gras: 'Règles spécifiques aux motos', texte: "N'accepter qu'un seul Passager par trajet et veiller au port obligatoire du casque homologué pour lui-même et son Passager." },
          ],
        },
        { sousTitre: '5.2 Obligations du Passager' },
        "Le Passager (ou le tiers bénéficiaire d'une réservation) s'engage à :",
        {
          liste: [
            "Être ponctuel au lieu de rendez-vous (le Conducteur n'est pas tenu d'attendre au-delà de 15 minutes sans accord préalable) ;",
            "Présenter le QR code généré par l'application au départ afin que le Conducteur valide son embarquement ;",
            'Respecter le Conducteur et son véhicule (propreté, calme, courtoisie) ;',
            'Porter obligatoirement un casque homologué pour tout trajet effectué à moto ;',
            'Ne transporter aucune marchandise illicite, dangereuse ou interdite par la loi.',
          ],
        },
      ],
    },
    {
      titre: '6. Règles spécifiques au Transport de Colis',
      blocs: [
        'Le service de cotransportage de colis est exclusivement réservé aux trajets effectués en voiture (ou véhicule fermé autorisé par Zemy). Les motos ne sont pas concernées par ce service.',
        {
          liste: [
            { gras: 'Taille et gabarit', texte: "Lors de la publication de son trajet, le Conducteur définit librement la taille maximale des colis qu'il accepte de transporter. L'Expéditeur s'engage à respecter strictement le gabarit annoncé." },
            { gras: 'Objets strictement interdits', texte: 'Sont formellement interdits : stupéfiants et produits illicites, armes, munitions, explosifs, matières inflammables, toxiques ou dangereuses, contrefaçons, animaux vivants, denrées périssables non adaptées au trajet, espèces, bijoux de grande valeur et documents officiels irremplaçables.' },
            { gras: 'Droit et devoir de contrôle', texte: "Pour sa sécurité juridique et pénale, le Conducteur a le droit et le devoir de vérifier le contenu du colis en présence de l'Expéditeur avant sa prise en charge. En cas de refus de l'Expéditeur, le Conducteur doit refuser le colis." },
            { gras: 'Emballage', texte: "L'Expéditeur est seul responsable de l'emballage, qui doit être solide, propre et adapté afin de protéger correctement le contenu durant tout le transport." },
            { gras: 'Suivi et preuve de livraison', texte: "L'expédition bénéficie d'un suivi de statuts dans l'application et est sécurisée par un code de confirmation. Le Destinataire doit communiquer ce code au Conducteur lors de la remise afin de valider officiellement la livraison." },
          ],
        },
      ],
    },
    {
      titre: '7. Conditions Financières, Réservation et Paiement',
      blocs: [
        {
          liste: [
            { gras: 'Réservation', texte: "Toute réservation (place ou colis) s'effectue exclusivement via l'application Zemy. Dès la confirmation par le Conducteur, un engagement ferme est établi." },
            { gras: 'Participation financière et frais de service', texte: "Lors de la publication de son trajet, le Conducteur fixe le montant de sa participation financière, dans le respect des plafonds définis par Zemy afin d'éviter toute pratique abusive ou concurrence déloyale. Zemy applique ensuite des frais de service destinés à couvrir le fonctionnement, la sécurisation et la maintenance de la plateforme. Le prix affiché au Passager ou à l'Expéditeur est un montant total fixe, frais de service inclus." },
            { gras: 'Modalités de paiement', texte: "Pour la phase de lancement, le paiement s'effectue exclusivement en ligne par Mobile Money (MTN MoMo, Moov Money, Celtiis). Zemy pourra ajouter d'autres moyens de paiement ultérieurement." },
            { gras: 'Sécurisation et reversement', texte: "Les fonds payés en ligne sont conservés de manière sécurisée (séquestre). Le Conducteur perçoit 100 % du montant qu'il a fixé lors de la publication du trajet, reversé dans un délai maximum de 24 heures — et généralement sous 2 heures — après confirmation de l'arrivée à destination (QR code scanné et trajet clôturé) ou de la remise du colis (code de livraison validé), sous réserve qu'aucun litige ne soit ouvert." },
          ],
        },
      ],
    },
    {
      titre: '8. Annulations et Remboursements',
      blocs: [
        "Dans le cadre de la phase de lancement de Zemy, la politique d'annulation suivante s'applique :",
        {
          liste: [
            {
              gras: "Par le Passager ou l'Expéditeur",
              sous: [
                { gras: "Plus d'une (1) heure avant l'heure de départ prévue", texte: 'Remboursement intégral (100 %) du montant total payé (Zemy ne prélève aucun frais de service).' },
                { gras: "Moins d'une (1) heure avant le départ ou non-présentation (no-show)", texte: "Aucun remboursement n'est effectué afin de dédommager le Conducteur et de couvrir les frais de service, sauf cas de force majeure dûment justifié ou faute du Conducteur." },
                { gras: 'Annulations répétées ou abusives', texte: "Zemy suit l'historique des annulations. Des annulations répétées ou abusives, même effectuées plus d'une heure avant le départ, pourront entraîner un avertissement, une limitation temporaire d'accès ou la suspension du compte." },
              ],
            },
            { gras: 'Par le Conducteur', texte: "L'annulation doit rester exceptionnelle. Le Passager ou l'Expéditeur est alors intégralement remboursé (frais de service inclus). Des annulations répétées ou injustifiées entraîneront la suspension du compte Conducteur." },
            { gras: 'Faute du Conducteur', texte: "En cas de retard important ou de non-présentation du Conducteur empêchant la réalisation du trajet, l'Utilisateur est intégralement remboursé (frais de service inclus)." },
          ],
        },
        "Zemy se réserve le droit de faire évoluer ces délais et conditions d'annulation ultérieurement, après information préalable des Utilisateurs conformément à l'article 12.",
      ],
    },
    {
      titre: '9. Responsabilité, Force Majeure et Litiges',
      blocs: [
        "Zemy agit exclusivement en tant qu'intermédiaire technologique de mise en relation et n'est ni transporteur, ni assureur.",
        {
          liste: [
            { gras: 'Covoiturage', texte: 'Le Conducteur demeure seul responsable de sa conduite, du respect du code de la route et de la couverture d\'assurance de son véhicule et de ses passagers.' },
            { gras: 'Colis', texte: "L'Expéditeur est seul responsable du contenu déclaré et de son emballage. Le Conducteur est responsable de la garde du colis depuis sa prise en charge jusqu'à sa remise au Destinataire." },
            { gras: 'Limitation de responsabilité', texte: "SinusTic SARL décline toute responsabilité en cas d'accident, de dommages (matériels ou corporels), de perte, de vol, de retard ou de désaccord survenant entre Utilisateurs, ainsi qu'en cas de force majeure (événements imprévisibles et irrésistibles tels que catastrophes naturelles, pannes réseau généralisées ou décisions administratives)." },
            { gras: 'Médiation', texte: "En cas de litige, les Utilisateurs s'engagent à privilégier un règlement à l'amiable. Tout incident doit être signalé au support Zemy dans les 24 heures suivant la fin prévue du trajet ou de la livraison. L'équipe support peut bloquer temporairement le reversement des fonds le temps d'une médiation, sans garantie de résultat." },
          ],
        },
      ],
    },
    {
      titre: '10. Protection des Données Personnelles',
      blocs: [
        "La protection de vos données personnelles est assurée conformément à la législation en vigueur en République du Bénin (notamment le Code du numérique). Vos données (identité, justificatifs, localisation, historique de trajets, informations de paiement) sont sécurisées et utilisées uniquement pour le fonctionnement, la sécurité et l'amélioration du service Zemy. SinusTic SARL ne vend jamais vos données à des tiers.",
        "Vous disposez d'un droit d'accès, de rectification et de suppression de vos données personnelles en contactant le support client. Les modalités détaillées de traitement figurent dans notre Politique de Confidentialité.",
      ],
    },
    {
      titre: '11. Suspension et Résiliation de compte',
      blocs: [
        "Zemy se réserve le droit de suspendre ou de supprimer définitivement le compte de tout Utilisateur ne respectant pas les présentes CGU, recevant régulièrement des avis négatifs, accumulant des annulations abusives ou adoptant un comportement dangereux, frauduleux ou inapproprié signalé par la communauté. L'Utilisateur concerné en est informé et peut contacter le support pour présenter ses explications.",
      ],
    },
    {
      titre: '12. Propriété Intellectuelle et Modification des CGU',
      blocs: [
        "L'ensemble des éléments composant l'application et le site Zemy (marque, logo, textes, interfaces, code) est la propriété exclusive de SinusTic SARL. Toute reproduction ou utilisation sans autorisation écrite est interdite.",
        "SinusTic SARL peut modifier les présentes CGU à tout moment pour accompagner l'évolution de ses services ou de la réglementation. Les Utilisateurs seront informés par notification dans l'application ou par email avant l'entrée en vigueur des modifications.",
      ],
    },
    {
      titre: '13. Support Client et Contact',
      blocs: [
        'Pour toute question, réclamation ou demande relative à vos données personnelles, vous pouvez contacter notre équipe support :',
        {
          liste: [
            { gras: 'Email du support', texte: EDITEUR.email },
            { gras: 'Téléphone', texte: EDITEUR.telephone },
          ],
        },
      ],
    },
    {
      titre: '14. Loi applicable et Juridiction compétente',
      blocs: [
        "Les présentes CGU sont régies par le droit de la République du Bénin. En cas de litige n'ayant pu être résolu à l'amiable, compétence exclusive est attribuée aux tribunaux compétents de Cotonou (République du Bénin).",
      ],
    },
  ],
};

// ---------------------------------------------------------------------------
// Politique de confidentialité
// ---------------------------------------------------------------------------

export const CONFIDENTIALITE: DocumentLegal = {
  id: 'confidentialite',
  titre: 'Politique de confidentialité',
  titreCourt: 'Confidentialité',
  version: '2026-12-03',
  dateEffet: '3 décembre 2026',
  essentiel: [
    "Nous collectons ce qu'il faut pour faire fonctionner Zemy : compte et date de naissance, vérification d'identité, trajets, paiements, messages et, pendant un trajet, la position du conducteur.",
    "Vos documents d'identité ne sont visibles que par l'équipe Zemy chargée de la vérification.",
    "Le numéro du conducteur n'est communiqué qu'aux passagers qui ont payé leur place.",
    "SinusTic SARL ne vend jamais vos données. Certaines sont transmises à nos prestataires (paiement, cartes, notifications), seulement quand c'est nécessaire.",
    "Vous pouvez consulter, corriger ou faire supprimer vos données en nous écrivant depuis l'application.",
  ],
  sections: [
    {
      titre: '1. Qui est responsable de vos données',
      blocs: [
        `Le responsable du traitement est ${EDITEUR.raisonSociale}, qui édite le service ${EDITEUR.nomService}.`,
        {
          liste: [
            ...identiteEditeur,
            { gras: "Dans l'application", texte: 'Profil > Nous contacter' },
          ],
        },
        "Cette politique s'applique dans le respect du Code du numérique de la République du Bénin, qui encadre la protection des données à caractère personnel.",
      ],
    },
    {
      titre: '2. Les données que nous collectons',
      blocs: [
        {
          liste: [
            { gras: 'Compte', texte: 'nom et prénom, date de naissance, numéro de téléphone, e-mail, pays, photo de profil si vous en ajoutez une, mot de passe (enregistré sous forme chiffrée, jamais lisible).' },
            { gras: "Vérification d'identité", texte: 'photos de votre pièce d\'identité (recto et verso), selfie et selfie avec la pièce.' },
            { gras: 'Conducteurs', texte: "numéro, date d'expiration et photo du permis de conduire ; numéro, date d'expiration et photo de l'assurance ; type, modèle, couleur et plaque du véhicule." },
            { gras: 'Trajets et réservations', texte: "lieux de départ et d'arrivée, arrêts, dates, places, prix, propositions de prix, historique, préférences de voyage (musique, discussion, climatisation…)." },
            { gras: 'Accompagnants', texte: "quand vous réservez plusieurs places : le nom et le prénom des personnes qui voyagent avec vous, et s'il s'agit d'enfants. Aucune pièce d'identité n'est demandée pour eux." },
            { gras: 'Colis', texte: "poids, taille, lieux d'enlèvement et de livraison, nom et téléphone de l'expéditeur et du destinataire." },
            { gras: 'Paiements et retraits', texte: 'montants, opérateur et numéro Mobile Money, références des transactions. Nous ne recevons jamais votre code secret Mobile Money.' },
            { gras: 'Position', texte: "votre position précise quand vous utilisez « autour de moi », choisissez une adresse sur la carte ou consultez la météo ; pour le conducteur, sa position pendant un trajet en cours, application ouverte." },
            { gras: 'Messages', texte: 'vos échanges avec les autres utilisateurs et avec le support.' },
            { gras: 'Avis', texte: 'les notes et avis donnés et reçus.' },
            { gras: 'Données techniques', texte: "identifiant de notification de votre téléphone, type d'appareil, version de l'application, journaux de connexion, et adresse IP au moment où vous acceptez les documents légaux." },
          ],
        },
      ],
    },
    {
      titre: '3. Pourquoi nous les utilisons',
      blocs: [
        {
          liste: [
            { gras: 'Fournir le service (contrat)', texte: 'créer votre compte, publier et réserver des trajets, envoyer des colis, encaisser et reverser les paiements, rembourser, vous envoyer billets, rappels et notifications, répondre au support.' },
            { gras: 'Assurer la sécurité (intérêt légitime)', texte: "vérifier l'identité des utilisateurs, leur âge (18 ans minimum) et les documents des conducteurs, indiquer au conducteur qui monte dans son véhicule, détecter la fraude, masquer automatiquement les coordonnées dans la messagerie, traiter les signalements." },
            { gras: 'Respecter la loi (obligation légale)', texte: 'tenir la comptabilité, répondre aux demandes des autorités habilitées, conserver la preuve de votre acceptation des documents légaux.' },
            { gras: 'Position et notifications (consentement)', texte: 'vous les autorisez dans les réglages de votre téléphone et pouvez les retirer à tout moment.' },
          ],
        },
        "Nous ne prenons aucune décision importante vous concernant de façon entièrement automatique : un refus de vérification ou une suspension de compte est décidé par l'équipe Zemy.",
      ],
    },
    {
      titre: '4. Qui peut voir vos données',
      blocs: [
        {
          liste: [
            { gras: 'Les autres utilisateurs, seulement pour un trajet commun', texte: "le conducteur voit le nom, la photo, la note et les détails de la réservation du passager, dont le nom de ses accompagnants ; le passager voit le nom, la photo, la note et le véhicule du conducteur. Le numéro de téléphone du conducteur n'est montré qu'aux passagers dont la place est payée. Pendant le trajet, la position du conducteur est visible par ses passagers. Pour un colis, le conducteur voit le nom et le numéro du destinataire. Votre date de naissance n'est jamais montrée aux autres utilisateurs." },
            { gras: "L'équipe Zemy", texte: "pour ce qui relève de sa mission (vérification, support, finances). Les documents d'identité sont stockés dans un espace privé, accessible uniquement aux administrateurs." },
            { gras: 'Nos prestataires, uniquement pour le service qu\'ils rendent', texte: "FeexPay et les opérateurs Mobile Money (paiements, remboursements, retraits) ; Google (cartes, recherche d'adresses, itinéraires, et Firebase pour les notifications) ; Expo (envoi des notifications et mises à jour de l'application) ; OSRM (calcul d'itinéraires à partir des coordonnées des trajets) ; Open-Meteo (météo à partir de votre position) ; QR Server (fabrication de l'image du QR code du billet, qui ne contient que le numéro de billet) ; notre hébergeur et notre service d'envoi d'e-mails." },
            { gras: 'Les autorités', texte: 'lorsque la loi nous y oblige (réquisition judiciaire, par exemple).' },
          ],
        },
        { encadre: 'SinusTic SARL ne vend pas vos données et ne les loue pas à des fins publicitaires.' },
      ],
    },
    {
      titre: '5. Données traitées hors du Bénin',
      blocs: [
        "Certains prestataires (notamment Google, Expo, Open-Meteo et QR Server) traitent des données sur des serveurs situés hors du Bénin. Nous ne leur transmettons que ce qui est nécessaire au service rendu et choisissons des prestataires qui s'engagent à protéger les données qu'ils traitent.",
      ],
    },
    {
      titre: '6. Combien de temps nous les gardons',
      blocs: [
        {
          liste: [
            { gras: 'Compte, trajets, messages et avis', texte: 'tant que votre compte est actif. Après la fermeture du compte, ils sont supprimés ou rendus anonymes dans un délai de 30 jours, sauf litige en cours.' },
            { gras: 'Documents de vérification', texte: "(pièce d'identité, selfie, permis, assurance) : tant que le compte est actif, puis supprimés dans les 30 jours suivant sa fermeture." },
            { gras: 'Position du conducteur', texte: 'seule la dernière position connue est enregistrée sur le trajet ; elle est remplacée à chaque mise à jour.' },
            { gras: 'Paiements, remboursements et retraits', texte: '10 ans, durée de conservation des pièces comptables.' },
            { gras: "Preuve d'acceptation des documents légaux", texte: 'pendant la durée du compte, puis 5 ans.' },
          ],
        },
      ],
    },
    {
      titre: '7. Comment nous les protégeons',
      blocs: [
        "Les échanges entre l'application et nos serveurs sont chiffrés (HTTPS). Les mots de passe sont enregistrés sous forme chiffrée. Sur votre téléphone, vos jetons de connexion sont conservés dans l'espace sécurisé du système. Les documents d'identité ne sont jamais accessibles par un lien public. L'accès aux données est limité aux personnes qui en ont besoin.",
        'Aucun système n\'étant infaillible, nous vous informerons si une violation de données présente un risque pour vous.',
      ],
    },
    {
      titre: '8. Vos droits',
      blocs: [
        'Vous pouvez à tout moment :',
        {
          liste: [
            'accéder à vos données et en obtenir une copie ;',
            'les corriger (la plupart directement dans votre profil ; la date de naissance, par le support) ;',
            'demander leur suppression et la fermeture de votre compte ;',
            "vous opposer à un traitement ou demander qu'il soit limité, pour un motif légitime ;",
            'retirer votre consentement à la position ou aux notifications, dans les réglages de votre téléphone.',
          ],
        },
        `Écrivez-nous depuis l'application (Profil > Nous contacter) ou à ${EDITEUR.email}. Nous pouvons vous demander de prouver votre identité et vous répondons dans un délai d'un mois.`,
        "Si vous estimez que vos droits ne sont pas respectés, vous pouvez saisir l'Autorité de protection des données à caractère personnel du Bénin (APDP).",
      ],
    },
    {
      titre: '9. Autorisations du téléphone',
      blocs: [
        {
          liste: [
            { gras: 'Position', texte: 'pour trouver des trajets autour de vous, choisir une adresse et, pour le conducteur, partager sa position pendant le trajet. Sans elle, vous pouvez saisir les adresses à la main.' },
            { gras: 'Appareil photo et photos', texte: "pour la vérification d'identité, votre photo de profil et le scan des billets et des colis." },
            { gras: 'Notifications', texte: 'pour vos réservations, paiements, rappels de départ et messages.' },
          ],
        },
      ],
    },
    {
      titre: '10. Mineurs',
      blocs: [
        "Un compte Zemy est réservé aux personnes de 18 ans et plus : votre date de naissance est demandée pour le vérifier. Un mineur peut voyager comme accompagnant, sous la responsabilité de l'adulte qui réserve ; seuls son nom et son prénom sont alors demandés. Si vous pensez qu'un mineur a créé un compte, contactez-nous pour que nous le supprimions.",
      ],
    },
    {
      titre: '11. Modifications',
      blocs: [
        "Si cette politique change, la nouvelle version vous est présentée dans l'application avec sa date d'entrée en vigueur, et votre accord vous est demandé.",
      ],
    },
  ],
};

export const DOCUMENTS_LEGAUX: Record<DocumentId, DocumentLegal> = {
  cgu: CGU,
  confidentialite: CONFIDENTIALITE,
};

/** Versions en vigueur, à faire accepter : { cgu: '2026-12-03', confidentialite: '2026-12-03' }. */
export const VERSIONS_EN_VIGUEUR: Record<DocumentId, string> = {
  cgu: CGU.version,
  confidentialite: CONFIDENTIALITE.version,
};
