/**
 * Génère les pages légales du site public à partir des textes de l'application :
 *   public/conditions/index.html       ← CGU
 *   public/confidentialite/index.html  ← politique de confidentialité
 *
 * Source unique : ../frontend/src/features/legal/documents.ts (lu directement
 * par Node, qui ignore les types TypeScript). Après toute modification des
 * textes, relancer depuis le dossier dashboard :
 *
 *   node scripts/pages-legales.mjs
 *
 * puis publier le dashboard (site) ET l'application (OTA) pour que les deux
 * versions restent identiques.
 *
 * L'avertissement « MODULE_TYPELESS_PACKAGE_JSON » de Node est normal : le
 * fichier source appartient à l'application mobile, qui n'est pas un module ES.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const ICI = path.dirname(fileURLToPath(import.meta.url))
const SOURCE = path.resolve(ICI, '../../frontend/src/features/legal/documents.ts')
const PUBLIC = path.resolve(ICI, '../public')

const { CGU, CONFIDENTIALITE, EDITEUR } = await import(pathToFileURL(SOURCE).href)

const echapper = (texte) =>
  String(texte).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** Élément de liste : texte, ou intitulé en gras (« Âge minimum : … ») avec une sous-liste éventuelle. */
function element(e) {
  if (typeof e === 'string') return `<li>${echapper(e)}</li>`
  const suite = e.texte || e.sous ? ' :' : ''
  const texte = e.texte ? ` ${echapper(e.texte)}` : ''
  const sous = e.sous ? `<ul>${e.sous.map(element).join('')}</ul>` : ''
  return `<li><strong>${echapper(e.gras)}${suite}</strong>${texte}${sous}</li>`
}

function bloc(b) {
  if (typeof b === 'string') return `<p>${echapper(b)}</p>`
  if (b.sousTitre) return `<h3>${echapper(b.sousTitre)}</h3>`
  if (b.liste) return `<ul>${b.liste.map(element).join('')}</ul>`
  return `<p class="legal-encadre">${echapper(b.encadre)}</p>`
}

const PAGES = [
  { doc: CGU, dossier: 'conditions', description: "Conditions générales d'utilisation de Zemy : réservation, paiement, annulation, remboursement et règles de la communauté." },
  { doc: CONFIDENTIALITE, dossier: 'confidentialite', description: 'Politique de confidentialité de Zemy : données collectées, utilisation, partage, conservation et vos droits.' },
]

function page({ doc, dossier, description }) {
  const autre = PAGES.find((p) => p.dossier !== dossier)
  return `<!DOCTYPE html>
<html lang="fr">

<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${echapper(doc.titre)} – Zemy</title>
  <meta name="description" content="${echapper(description)}">
  <meta name="theme-color" content="#13203B">
  <link rel="icon" type="image/png" href="/images/logozemy.png">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Figtree:wght@400;500;600;700;800&display=swap">
  <link rel="stylesheet" href="/css/zemy.css">
</head>

<body>
  <!-- Page générée par scripts/pages-legales.mjs depuis l'application : ne pas modifier à la main. -->
  <a class="lien-evitement" href="#contenu">Aller au contenu</a>

  <header class="entete">
    <div class="conteneur">
      <a class="logo" href="/" aria-label="Zemy, accueil"><img src="/images/logozemy.png" alt="Zemy" width="83" height="30"></a>
      <nav class="navigation" aria-label="Navigation principale">
        <a href="/#fonctionnement">Comment ça marche</a>
        <a href="/#securite">Sécurité</a>
        <a href="/about">À propos</a>
        <a href="/contact">Contact</a>
      </nav>
      <a class="bouton bouton-bleu" href="/download">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v12m0 0-5-5m5 5 5-5M5 20h14"/></svg>
        <span>Télécharger l'app</span>
      </a>
    </div>
  </header>

  <main id="contenu">
    <section class="entete-page" aria-labelledby="titre-page">
      <div class="conteneur">
        <h1 id="titre-page">${echapper(doc.titre)}</h1>
        <p class="chapo">En vigueur depuis le ${echapper(doc.dateEffet)}. Ce texte est le même que celui accepté dans l'application Zemy.</p>
      </div>
    </section>

    <section class="section">
      <div class="conteneur legal">
        <aside class="legal-essentiel" aria-labelledby="titre-essentiel">
          <h2 id="titre-essentiel">L'essentiel</h2>
          <ul>
            ${doc.essentiel.map((p) => `<li>${echapper(p)}</li>`).join('\n            ')}
          </ul>
        </aside>
${doc.sections.map((s) => `
        <section class="legal-section">
          <h2>${echapper(s.titre)}</h2>
          ${s.blocs.map(bloc).join('\n          ')}
        </section>`).join('')}

        <p class="legal-pied">À lire aussi : <a href="/${autre.dossier}">${echapper(autre.doc.titre)}</a>. Une question ? <a href="mailto:${echapper(EDITEUR.email)}">${echapper(EDITEUR.email)}</a></p>
      </div>
    </section>
  </main>

  <footer class="pied">
    <div class="conteneur">
      <div>
        <img src="/images/logozemy.png" alt="Zemy" width="77" height="28">
        <p>Covoiturage et envoi de colis entre les villes du Bénin.</p>
      </div>
      <div>
        <h2>Pages</h2>
        <ul>
          <li><a href="/">Accueil</a></li>
          <li><a href="/about">À propos</a></li>
          <li><a href="/download">Télécharger l'application</a></li>
          <li><a href="/contact">Contact</a></li>
          <li><a href="/conditions"${dossier === 'conditions' ? ' aria-current="page"' : ''}>Conditions d'utilisation</a></li>
          <li><a href="/confidentialite"${dossier === 'confidentialite' ? ' aria-current="page"' : ''}>Confidentialité</a></li>
        </ul>
      </div>
      <div>
        <h2>Nous joindre</h2>
        <ul>
          <li><a href="mailto:${echapper(EDITEUR.email)}">${echapper(EDITEUR.email)}</a></li>
          <li><a href="tel:${EDITEUR.telephone.replace(/\s/g, '')}">${echapper(EDITEUR.telephone)}</a></li>
          <li>Du lundi au vendredi, 9 h – 18 h</li>
        </ul>
      </div>
      <p class="mentions">© <span data-annee>2026</span> Zemy. Tous droits réservés.</p>
    </div>
  </footer>

  <script>
    document.querySelectorAll('[data-annee]').forEach(function (el) { el.textContent = new Date().getFullYear() })
  </script>
</body>

</html>
`
}

for (const p of PAGES) {
  const dossier = path.join(PUBLIC, p.dossier)
  mkdirSync(dossier, { recursive: true })
  writeFileSync(path.join(dossier, 'index.html'), page(p), 'utf8')
  console.log(`public/${p.dossier}/index.html (${p.doc.titre}, version ${p.doc.version})`)
}
