import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// Validate the submitted artifact, not only the source configuration.
const plist = process.argv[2];
assert.ok(plist, 'Pass the built app Info.plist path');
const purpose = execFileSync('/usr/bin/plutil', ['-extract', 'NSMotionUsageDescription', 'raw', '-o', '-', plist], { encoding: 'utf8' }).trim();
assert.ok(purpose.length >= 10, 'Motion purpose must explain access to the user');
const config = JSON.parse(readFileSync(fileURLToPath(new URL('../apps/mobile/app.json', import.meta.url)), 'utf8'));
const location = config.expo.plugins.find((entry) => Array.isArray(entry) && entry[0] === 'expo-location');
assert.equal(location?.[1]?.motionUsagePermission, purpose, 'Built motion purpose differs from persistent Expo configuration');
console.log('PASS: built motion purpose is present and matches Expo configuration');
