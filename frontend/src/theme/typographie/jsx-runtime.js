/**
 * Runtime JSX de l'application (production) : identique à celui de React, sauf que
 * <Text> et <TextInput> sont affichés avec la police Zemy (voir TexteZemy.ts).
 * Branché par metro.config.js pour les fichiers de l'application uniquement.
 */
'use strict';
const runtime = require('react/jsx-runtime');
const { composantAvecPolice } = require('./TexteZemy');

exports.Fragment = runtime.Fragment;
exports.jsx = function jsx(type, props, key) {
  return runtime.jsx(composantAvecPolice(type), props, key);
};
exports.jsxs = function jsxs(type, props, key) {
  return runtime.jsxs(composantAvecPolice(type), props, key);
};
