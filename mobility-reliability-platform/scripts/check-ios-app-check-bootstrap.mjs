import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export function inspectBootstrap(delegate, bridge, config) {
  const configureCalls = [...delegate.matchAll(/^\s*FirebaseApp\.configure\(\)\s*$/gm)];
  const factoryCalls = [...delegate.matchAll(/^\s*RNFBAppCheckModule\.sharedInstance\(\)\s*$/gm)];
  const pluginNames = config.expo.plugins.map((entry) => Array.isArray(entry) ? entry[0] : entry);
  return {
    firebaseConfigureExactlyOnce: configureCalls.length === 1,
    appCheckFactoryExactlyOnce: factoryCalls.length === 1,
    factoryBeforeFirebase: factoryCalls.length === 1 && configureCalls.length === 1
      && factoryCalls[0].index < configureCalls[0].index,
    swiftBridgeImportsAppCheck: /^\s*#import "RNFBAppCheckModule\.h"\s*$/m.test(bridge),
    officialPluginConfigured: pluginNames.includes('@react-native-firebase/app-check'),
    orderGuardConfigured: pluginNames.includes('./plugins/withAppCheckBootstrap.cjs'),
  };
}

export function readNativeBootstrap() {
  return inspectBootstrap(
    readFileSync(new URL('../apps/mobile/ios/app/AppDelegate.swift', import.meta.url), 'utf8'),
    readFileSync(new URL('../apps/mobile/ios/app/app-Bridging-Header.h', import.meta.url), 'utf8'),
    JSON.parse(readFileSync(new URL('../apps/mobile/app.json', import.meta.url), 'utf8')),
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const checks = readNativeBootstrap();
  console.log(JSON.stringify(checks));
  if (Object.values(checks).some((value) => !value)) {
    console.error('FAIL APP_CHECK_NATIVE_BOOTSTRAP: provider factory must precede the single Firebase initialization and survive prebuild.');
    process.exitCode = 1;
  } else console.log('PASS iOS App Check native bootstrap and persistent config');
}
