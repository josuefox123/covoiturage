/**
 * Contexte interne de React Native qui indique si un <Text> est imbriqué dans
 * un autre <Text> (il en hérite alors la police). Version Android / iOS.
 */
// @ts-ignore : module interne de React Native, sans déclaration de types
import TextAncestorContext from 'react-native/Libraries/Text/TextAncestorContext';

export default TextAncestorContext as React.Context<boolean>;
