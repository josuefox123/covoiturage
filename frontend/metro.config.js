const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);

// Police Zemy : les fichiers de l'application (app/, src/) utilisent un runtime JSX
// qui affiche <Text> et <TextInput> avec Figtree (src/theme/typographie).
// Les bibliothèques (node_modules) et ce runtime lui-même gardent celui de React.
const DOSSIER_TYPO = path.join(__dirname, 'src', 'theme', 'typographie');
const RUNTIMES = {
  'react/jsx-runtime': path.join(DOSSIER_TYPO, 'jsx-runtime.js'),
  'react/jsx-dev-runtime': path.join(DOSSIER_TYPO, 'jsx-dev-runtime.js'),
};
const resolveurParDefaut = config.resolver.resolveRequest;
// Windows : « c:\ » et « C:\ » désignent le même dossier.
const normaliser = (p) => (process.platform === 'win32' ? p.toLowerCase() : p);
const DOSSIER_TYPO_NORMALISE = normaliser(DOSSIER_TYPO + path.sep);

config.resolver.resolveRequest = (context, moduleName, platform) => {
  const resoudre = resolveurParDefaut || context.resolveRequest;
  const origine = normaliser(context.originModulePath || '');
  if (
    RUNTIMES[moduleName] &&
    !origine.includes(`${path.sep}node_modules${path.sep}`) &&
    !origine.startsWith(DOSSIER_TYPO_NORMALISE)
  ) {
    return { type: 'sourceFile', filePath: RUNTIMES[moduleName] };
  }
  return resoudre(context, moduleName, platform);
};

module.exports = config;
