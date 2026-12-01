import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { inspectBootstrap, readNativeBootstrap } from './check-ios-app-check-bootstrap.mjs';
const require = createRequire(import.meta.url);
const plugin = require('../apps/mobile/plugins/withAppCheckBootstrap.cjs');
const { normalizeSwiftAppDelegate } = plugin;
const config = JSON.parse(readFileSync(new URL('../apps/mobile/app.json', import.meta.url)));
const source = 'import FirebaseCore\n// @generated begin @react-native-firebase/app-didFinishLaunchingWithOptions\n  FirebaseApp.configure()\n// @generated end @react-native-firebase/app-didFinishLaunchingWithOptions\n  factory.startReactNative()\n';

test('actual generated iOS entrypoint installs App Check before Firebase and keeps persistent config', { skip: !existsSync(new URL('../apps/mobile/ios/app/AppDelegate.swift', import.meta.url)) }, () => {
  for (const [name, passed] of Object.entries(readNativeBootstrap())) assert.equal(passed, true, name);
});

test('persistent Expo config registers the official plugin and applies the order guard after it', () => {
  const names = config.expo.plugins.map((entry) => Array.isArray(entry) ? entry[0] : entry);
  const official = names.indexOf('@react-native-firebase/app-check');
  assert(official >= 0);
  assert(names.indexOf('./plugins/withAppCheckBootstrap.cjs') > official);
});

test('normalizer adds one provider factory before the single existing Firebase configure', () => {
  const result = normalizeSwiftAppDelegate(source);
  const checks = inspectBootstrap(result, '#import "RNFBAppCheckModule.h"', config);
  assert(Object.values(checks).every(Boolean));
  assert.equal(normalizeSwiftAppDelegate(result), result);
  assert(result.includes('factory.startReactNative()'));
});

test('installed official RNFB Swift plugin output is normalized without double Firebase initialization', () => {
  const { modifySwiftAppDelegate, modifySwiftBridgingHeaderContents } = require('../apps/mobile/node_modules/@react-native-firebase/app-check/plugin/build/ios/appDelegate.js');
  const officialOutput = modifySwiftAppDelegate(source);
  const result = normalizeSwiftAppDelegate(officialOutput);
  const bridge = modifySwiftBridgingHeaderContents('// existing bridge\n');
  assert(Object.values(inspectBootstrap(result, bridge, config)).every(Boolean));
  assert.equal(normalizeSwiftAppDelegate(result), result);
});

test('actual Expo appDelegate mod applies the guard, not only the pure helper', async () => {
  const result = await plugin({}).mods.ios.appDelegate({ modResults: { language: 'swift', contents: source }, modRequest: { platform: 'ios', modName: 'appDelegate' } });
  assert.equal(result.modResults.contents, normalizeSwiftAppDelegate(source));
});

test('unknown native shapes fail closed instead of silently producing an invalid startup sequence', () => {
  assert.throws(() => normalizeSwiftAppDelegate('factory.startReactNative()'));
  assert.throws(() => normalizeSwiftAppDelegate('FirebaseApp.configure()\nFirebaseApp.configure()\n'));
  assert.throws(() => normalizeSwiftAppDelegate('FirebaseApp.configure()\nFirebaseApp.configure()\nFirebaseApp.configure()\n'));
});

test('guard catches the build8 missing-native-factory pattern rather than treating JS initialization as sufficient', () => {
  const result = inspectBootstrap('FirebaseApp.configure()\nfactory.startReactNative()\n', '// Empty bridge\n', { expo: { plugins: ['@react-native-firebase/app'] } });
  assert.equal(result.firebaseConfigureExactlyOnce, true);
  assert.equal(result.appCheckFactoryExactlyOnce, false);
  assert.equal(result.factoryBeforeFirebase, false);
  assert.equal(result.swiftBridgeImportsAppCheck, false);
  assert.equal(result.officialPluginConfigured, false);
});

test('guard rejects an official-plugin output with repeated Firebase configure or reversed order', () => {
  const config = { expo: { plugins: ['@react-native-firebase/app-check', './plugins/withAppCheckBootstrap.cjs'] } };
  const result = inspectBootstrap('FirebaseApp.configure()\nRNFBAppCheckModule.sharedInstance()\nFirebaseApp.configure()\n', '#import "RNFBAppCheckModule.h"\n', config);
  assert.equal(result.firebaseConfigureExactlyOnce, false);
  assert.equal(result.factoryBeforeFirebase, false);
});
