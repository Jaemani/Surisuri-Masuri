import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import tokens from '../../../../../packages/design-tokens/tokens.json';

vi.mock('@expo/vector-icons', () => ({ MaterialCommunityIcons: 'Icon' }));
vi.mock('react-native', () => ({
  Pressable: 'Pressable', Text: 'Text', TextInput: 'TextInput', View: 'View',
  StyleSheet: { create: (value: unknown) => value },
}));
import { BottomNavigation, colors, ProductButton, StatusPill } from './ProductUi';

function flatten(value: any): any {
  return Array.isArray(value) ? Object.assign({}, ...value.map(flatten)) : value || {};
}
function children(node: any): any[] { return React.Children.toArray(node.props.children); }

beforeEach(() => vi.stubGlobal('React', React));
afterEach(() => vi.unstubAllGlobals());

describe('mobile logo-aligned semantic palette', () => {
  it('uses every shared semantic token without legacy teal aliases', () => {
    for (const [key, value] of Object.entries(tokens)) expect(colors[key as keyof typeof colors]).toBe(value);
    expect(Object.keys(colors).some((key) => /teal/i.test(key))).toBe(false);
  });

  it('uses primary and pressed blue for the actual primary button', () => {
    const node = ProductButton({ label: '시작', onPress: vi.fn(), icon: 'play' });
    expect(flatten(node.props.style({ pressed: false })).backgroundColor).toBe(tokens.primary);
    expect(flatten(node.props.style({ pressed: true })).backgroundColor).toBe(tokens.primaryPressed);
    expect(children(node)[0].props.color).toBe(tokens.onPrimary);
    expect(node.props.accessibilityState.disabled).toBe(false);
  });

  it('keeps secondary icon/text readable on the blue soft surface and preserves danger', () => {
    const node = ProductButton({ label: '상세', onPress: vi.fn(), icon: 'chevron-right', variant: 'secondary' });
    expect(flatten(node.props.style({ pressed: false })).backgroundColor).toBe(tokens.primarySoft);
    expect(children(node)[0].props.color).toBe(tokens.primaryPressed);
    expect(flatten(children(node)[1].props.style).color).toBe(tokens.primaryPressed);
    const danger = ProductButton({ label: '삭제', onPress: vi.fn(), variant: 'danger' });
    expect(flatten(danger.props.style({ pressed: false })).backgroundColor).toBe(tokens.danger);
  });

  it('keeps ordinary status blue and uses green only for explicit success', () => {
    const primary = StatusPill({ label: '진행 중' });
    const success = StatusPill({ label: '정상 작동', tone: 'success' });
    expect(flatten(primary.props.style).backgroundColor).toBe(tokens.primarySoft);
    expect(flatten(children(primary)[0].props.style).color).toBe(tokens.primaryPressed);
    expect(flatten(success.props.style).backgroundColor).toBe(tokens.successSoft);
    expect(flatten(children(success)[0].props.style).color).toBe(tokens.success);
  });

  it('uses the blue family for the actual selected navigation item', () => {
    const navigation = BottomNavigation({ activeTab: 'home', onChange: vi.fn() });
    const home = children(navigation)[0];
    expect(flatten(home.props.style({ pressed: false })).backgroundColor).toBe(tokens.primarySoft);
    expect(children(home)[0].props.color).toBe(tokens.primaryPressed);
    expect(home.props.accessibilityState.selected).toBe(true);
  });
});
