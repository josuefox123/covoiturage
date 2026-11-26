/**
 * Contexte interne de react-native-web qui indique si un <Text> est imbriqué
 * dans un autre <Text>. Version web.
 */
// @ts-ignore : module interne de react-native-web, sans déclaration de types
import TextAncestorContext from 'react-native-web/dist/exports/Text/TextAncestorContext';

export default TextAncestorContext as React.Context<boolean>;
