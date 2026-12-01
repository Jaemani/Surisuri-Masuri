import React from 'react';
// @ts-expect-error Node-only asset loader for this host-widget test; app tsconfig excludes Node types.
import { createRequire } from 'node:module';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Render the actual screen's element tree and invoke its actual input handlers.
// Native widgets are host stubs; this is not an iOS device/E2E assertion.
const hooks = vi.hoisted(() => ({ values: [] as unknown[], index: 0 }));
vi.mock('react', async (original) => ({
  ...await original<typeof import('react')>(),
  useState: (initial: unknown) => {
    const index = hooks.index++;
    if (!(index in hooks.values)) hooks.values[index] = initial;
    return [hooks.values[index], (value: unknown) => { hooks.values[index] = typeof value === 'function' ? value(hooks.values[index]) : value; }];
  },
}));
vi.mock('react-native', () => ({
  ActivityIndicator: 'ActivityIndicator', Image: 'Image', KeyboardAvoidingView: 'KeyboardAvoidingView',
  Platform: { OS: 'ios' }, Pressable: 'Pressable', SafeAreaView: 'SafeAreaView', ScrollView: 'ScrollView',
  StyleSheet: { create: (value: unknown) => value }, TextInput: 'TextInput', View: 'View',
}));
vi.mock('./ProductUi', () => ({ colors: {}, Text: 'Text' }));
vi.mock('./ServiceHelp', () => ({ ServiceHelp: 'ServiceHelp' }));
import { FirebaseSignInScreen } from './FirebaseSignInScreen';

function nodes(tree: any): any[] {
  if (!tree || typeof tree !== 'object') return [];
  return [tree, ...React.Children.toArray(tree.props?.children).flatMap(nodes)];
}
function render(phase: 'signed_out' | 'verification_sent' | 'checking' = 'signed_out') {
  hooks.index = 0;
  return nodes(FirebaseSignInScreen({ phase, error: null, onSendCode: send, onConfirmCode: confirm, onReset: reset }));
}
function field(tree: any[], label: string) { return tree.find((node) => node.props?.accessibilityLabel === label); }
function submit(tree: any[]) { return tree.find((node) => node.type === 'Pressable' && node.props.style instanceof Function); }
const consentLabel = '전화번호 전송·보관 및 스팸·악용 방지 이용에 동의';
const send = vi.fn(async () => undefined), confirm = vi.fn(async () => undefined), reset = vi.fn();
const nativeAssets = createRequire(import.meta.url).extensions;
const originalPngLoader = nativeAssets['.png'];
beforeEach(() => {
  hooks.values = []; vi.clearAllMocks(); vi.stubGlobal('React', React);
  nativeAssets['.png'] = (module: { exports: unknown }) => { module.exports = 1; };
});
afterEach(() => {
  if (originalPngLoader) nativeAssets['.png'] = originalPngLoader;
  else delete nativeAssets['.png'];
  vi.unstubAllGlobals();
});

describe('phone Auth consent screen interactions', () => {
  it('starts unchecked, discloses Google US processing before SMS, and never sends while unchecked', () => {
    let tree = render();
    expect(field(tree, consentLabel).props.accessibilityState.checked).toBe(false);
    const text = tree.filter((node) => node.type === 'Text').map((node) => node.props.children).join(' ');
    expect(text).toContain('Google의 미국 서버로 전송·보관');
    expect(text).toContain('Google 서비스의 스팸·악용 방지');
    expect(tree.some((node) => node.type === 'ServiceHelp')).toBe(true);
    field(tree, '휴대폰 번호').props.onChangeText('01012345678'); tree = render();
    expect(submit(tree).props.disabled).toBe(true);
    submit(tree).props.onPress(); expect(send).not.toHaveBeenCalled();
  });
  it('requires the actual checkbox action and passes explicit consent; unchecking blocks again', () => {
    let tree = render(); field(tree, '휴대폰 번호').props.onChangeText('01012345678'); tree = render();
    field(tree, consentLabel).props.onPress(); tree = render();
    expect(field(tree, consentLabel).props.accessibilityState.checked).toBe(true);
    expect(submit(tree).props.disabled).toBe(false);
    submit(tree).props.onPress(); expect(send).toHaveBeenCalledWith('01012345678', true);
    send.mockClear(); field(tree, consentLabel).props.onPress(); tree = render();
    submit(tree).props.onPress(); expect(send).not.toHaveBeenCalled();
  });
  it('does not carry consent to edited phone numbers, reset verification or a fresh mount', () => {
    let tree = render(); field(tree, '휴대폰 번호').props.onChangeText('01012345678'); tree = render();
    field(tree, consentLabel).props.onPress(); tree = render();
    field(tree, '휴대폰 번호').props.onChangeText('01087654321'); tree = render();
    expect(field(tree, consentLabel).props.accessibilityState.checked).toBe(false);
    field(tree, consentLabel).props.onPress(); tree = render('verification_sent');
    tree.find((node) => node.type === 'Pressable' && !(node.props.style instanceof Function)).props.onPress();
    expect(reset).toHaveBeenCalledOnce(); tree = render();
    expect(field(tree, consentLabel).props.accessibilityState.checked).toBe(false);
    hooks.values = []; expect(field(render(), consentLabel).props.accessibilityState.checked).toBe(false);
  });
});
