import React from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ retry: vi.fn(), signOut: vi.fn(), runtime: null as any }));
vi.mock('react', async (original) => ({ ...await original<typeof import('react')>(), useState: () => [false, vi.fn()] }));
vi.mock('react-native', () => ({
  ActivityIndicator: 'ActivityIndicator', Alert: {}, Platform: { OS: 'ios' }, SafeAreaView: 'SafeAreaView',
  StyleSheet: { create: (value: unknown) => value }, View: 'View',
}));
vi.mock('expo-status-bar', () => ({ StatusBar: 'StatusBar' }));
vi.mock('../firebaseRuntime', () => ({ useProductRuntime: () => mocks.runtime }));
vi.mock('../../telemetry/useTripRecorder', () => ({ useTripRecorder: () => { throw new Error('must not create GPS on init error'); } }));
vi.mock('../../telemetry/backgroundLocationRuntime', () => ({ stopBackgroundLocation: vi.fn() }));
vi.mock('../useProductData', () => ({ useProductData: () => { throw new Error('must not load product data on init error'); } }));
vi.mock('./FirebaseSignInScreen', () => ({ FirebaseSignInScreen: 'FirebaseSignInScreen' }));
vi.mock('./RepairerScreen', () => ({ RepairerScreen: 'RepairerScreen' }));
vi.mock('./AccountDeletionScreen', () => ({ AccountDeletionScreen: 'AccountDeletionScreen' }));
vi.mock('./UserScreens', () => ({ openPhoneSettings: vi.fn(), UserDeviceScreen: 'UserDeviceScreen', UserHomeScreen: 'UserHomeScreen', UserRepairScreen: 'UserRepairScreen', UserSettingsScreen: 'UserSettingsScreen', UserSupportScreen: 'UserSupportScreen' }));
vi.mock('./ProductUi', () => ({ BottomNavigation: 'BottomNavigation', colors: {}, Text: 'Text' }));
import App from '../../../App';
function nodes(tree: any): any[] { return tree && typeof tree === 'object' ? [tree, ...React.Children.toArray(tree.props?.children).flatMap(nodes)] : []; }
beforeEach(() => {
  vi.clearAllMocks(); vi.stubGlobal('React', React);
  mocks.runtime = { phase: 'error', repository: null, authenticated: true, error: '보안 인증 확인이 지연되고 있어요. 다시 시도해 주세요.', retryInitialization: mocks.retry, signOut: mocks.signOut };
});
afterEach(() => vi.unstubAllGlobals());
it.each([true, false])('actual App error route retries initialization without signing out (authenticated=%s)', (authenticated) => {
  mocks.runtime.authenticated = authenticated;
  const route = App() as any;
  expect(route.props.onRetry).toBe(mocks.retry);
  const screen = nodes(route.type(route.props));
  expect(screen.some((node) => node.props?.children === mocks.runtime.error)).toBe(true);
  const retry = screen.find((node) => node.props?.accessibilityRole === 'button' && node.props.children === '다시 시도');
  retry.props.onPress(); expect(mocks.retry).toHaveBeenCalledOnce(); expect(mocks.signOut).not.toHaveBeenCalled();
  const otherAccount = screen.find((node) => node.props?.children === '다른 계정으로 로그인');
  if (authenticated) { otherAccount.props.onPress(); expect(mocks.signOut).toHaveBeenCalledOnce(); }
  else expect(otherAccount).toBeUndefined();
});
