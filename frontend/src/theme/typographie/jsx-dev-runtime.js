/**
 * Runtime JSX de l'application (développement) : voir jsx-runtime.js.
 */
'use strict';
const runtime = require('react/jsx-dev-runtime');
const { composantAvecPolice } = require('./TexteZemy');

exports.Fragment = runtime.Fragment;
exports.jsxDEV = function jsxDEV(type, ...reste) {
  return runtime.jsxDEV(composantAvecPolice(type), ...reste);
};
