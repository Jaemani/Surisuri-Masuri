const { withAppDelegate } = require('expo/config-plugins');

// RNFB26's Swift App Check mod can append a second FirebaseApp.configure()
// after the app mod's generated block. Keep one configuration and install the
// provider factory BEFORE it. Do not patch node_modules or weaken attestation.
function normalizeSwiftAppDelegate(contents) {
  const configurePattern = /^([\t ]*)FirebaseApp\.configure\(\)[\t ]*\r?$/gm;
  const configureCount = [...contents.matchAll(configurePattern)].length;
  if (!configureCount || configureCount > 2) {
    throw new Error('Unsupported Firebase default-app bootstrap; inspect AppDelegate before building.');
  }
  if (configureCount === 2 && !contents.includes('RNFBAppCheckModule.sharedInstance()')) {
    throw new Error('Unexpected duplicate Firebase initialization without the App Check plugin.');
  }
  let first = true;
  return contents
    .replace(/^[\t ]*RNFBAppCheckModule\.sharedInstance\(\)[\t ]*\r?\n/gm, '')
    .replace(configurePattern, (_line, indent) => {
      if (!first) return '';
      first = false;
      return `${indent}RNFBAppCheckModule.sharedInstance()\n${indent}FirebaseApp.configure()`;
    });
}

function withAppCheckBootstrap(config) {
  return withAppDelegate(config, (result) => {
    if (result.modResults.language !== 'swift') {
      throw new Error('This project App Check bootstrap requires a Swift AppDelegate.');
    }
    result.modResults.contents = normalizeSwiftAppDelegate(result.modResults.contents);
    return result;
  });
}

module.exports = withAppCheckBootstrap;
module.exports.normalizeSwiftAppDelegate = normalizeSwiftAppDelegate;
