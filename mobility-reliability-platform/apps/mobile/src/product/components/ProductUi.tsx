import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { ComponentProps, ReactNode } from 'react';
import { Pressable, StyleSheet, Text as NativeText, type TextProps, TextInput as NativeTextInput, type TextInputProps, View } from 'react-native';

import type { UserTab } from '../types';
import tokens from '../../../../../packages/design-tokens/tokens.json';

export const colors = {
  ...tokens,
  orange: tokens.warning,
  orangeWash: tokens.warningSoft,
  blue: tokens.primary,
  blueWash: tokens.primarySoft,
};

type ButtonProps = {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'quiet' | 'danger';
  disabled?: boolean;
  icon?: ProductIconName;
};

export type ProductIconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

export function Text({ maxFontSizeMultiplier = 2, ...props }: TextProps) {
  return <NativeText maxFontSizeMultiplier={maxFontSizeMultiplier} {...props} />;
}

export function TextInput({ maxFontSizeMultiplier = 2, ...props }: TextInputProps) {
  return <NativeTextInput maxFontSizeMultiplier={maxFontSizeMultiplier} {...props} />;
}

export function ProductIcon({
  color = colors.primaryPressed,
  name,
  size = 22,
}: {
  color?: string;
  name: ProductIconName;
  size?: number;
}) {
  return <MaterialCommunityIcons accessible={false} color={color} name={name} size={size} />;
}

export function ProductButton({ label, onPress, variant = 'primary', disabled = false, icon }: ButtonProps) {
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        variant === 'secondary' && styles.buttonSecondary,
        variant === 'quiet' && styles.buttonQuiet,
        variant === 'danger' && styles.buttonDanger,
        disabled && styles.buttonDisabled,
        pressed && !disabled && styles.buttonPressed,
        pressed && !disabled && variant === 'primary' && styles.buttonPrimaryPressed,
      ]}
    >
      {icon ? <MaterialCommunityIcons accessible={false} color={variant === 'secondary' || variant === 'quiet' ? colors.primaryPressed : colors.onPrimary} name={icon} size={20} style={styles.buttonIcon} /> : null}
      <Text style={[styles.buttonText, (variant === 'secondary' || variant === 'quiet') && styles.buttonTextDark]}>{label}</Text>
    </Pressable>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: object }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function DemoBadge({ label = '데모 화면' }: { label?: string }) {
  return (
    <View style={styles.demoBadge}>
      <View style={styles.demoDot} />
      <Text style={styles.demoBadgeText}>{label}</Text>
    </View>
  );
}

export function SectionHeading({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <View style={styles.sectionHeading}>
      <Text accessibilityRole="header" style={styles.sectionTitle}>{title}</Text>
      {action && onAction ? (
        <Pressable accessibilityRole="button" onPress={onAction} hitSlop={8}>
          <Text style={styles.sectionAction}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function StatusPill({ label, tone = 'primary' }: { label: string; tone?: 'primary' | 'success' | 'orange' | 'blue' | 'neutral' }) {
  return <View style={[styles.statusPill, styles[`statusPill${tone}`]]}><Text style={[styles.statusPillText, styles[`statusPillText${tone}`]]}>{label}</Text></View>;
}

const navItems: Array<{ tab: UserTab; label: string; icon: ProductIconName }> = [
  { tab: 'home', label: '홈', icon: 'home-outline' },
  { tab: 'repairs', label: '수리', icon: 'wrench-outline' },
  { tab: 'maintenance', label: '점검·관리', icon: 'shield-check-outline' },
  { tab: 'device', label: '내 기기', icon: 'wheelchair-accessibility' },
  { tab: 'support', label: '복지지원', icon: 'heart-outline' },
  { tab: 'settings', label: '설정·알림', icon: 'cog-outline' },
];

export function BottomNavigation({ activeTab, onChange }: { activeTab: UserTab; onChange: (tab: UserTab) => void }) {
  return (
    <View style={styles.bottomNav} accessibilityLabel="주요 메뉴">
      {navItems.map((item) => {
        const active = activeTab === item.tab;
        return (
          <Pressable
            key={item.tab}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            accessibilityLabel={item.label}
            onPress={() => onChange(item.tab)}
            style={({ pressed }) => [styles.navItem, active && styles.navItemActive, pressed && styles.navPressed]}
          >
            <MaterialCommunityIcons accessible={false} color={active ? colors.primaryPressed : colors.faint} name={item.icon} size={22} />
            <Text adjustsFontSizeToFit maxFontSizeMultiplier={1.35} minimumFontScale={0.8} numberOfLines={1} style={[styles.navLabel, active && styles.navLabelActive]}>{item.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: 22, borderWidth: 1, padding: 20 },
  button: { alignItems: 'center', backgroundColor: colors.primary, borderRadius: 15, flexDirection: 'row', justifyContent: 'center', minHeight: 54, paddingHorizontal: 18, paddingVertical: 14 },
  buttonSecondary: { backgroundColor: colors.primarySoft },
  buttonQuiet: { backgroundColor: colors.canvas },
  buttonDanger: { backgroundColor: colors.danger },
  buttonDisabled: { opacity: 0.45 },
  buttonPressed: { opacity: 0.78, transform: [{ scale: 0.99 }] },
  buttonPrimaryPressed: { backgroundColor: colors.primaryPressed },
  buttonIcon: { marginRight: 8 },
  buttonText: { color: colors.onPrimary, flex: 1, fontSize: 17, fontWeight: '800', textAlign: 'center' },
  buttonTextDark: { color: colors.primaryPressed },
  demoBadge: { alignItems: 'center', alignSelf: 'flex-start', backgroundColor: colors.warningSoft, borderRadius: 99, flexDirection: 'row', paddingHorizontal: 10, paddingVertical: 6 },
  demoDot: { backgroundColor: colors.warning, borderRadius: 4, height: 8, marginRight: 6, width: 8 },
  demoBadgeText: { color: colors.warning, fontSize: 12, fontWeight: '800' },
  sectionHeading: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12 },
  sectionTitle: { color: colors.ink, fontSize: 20, fontWeight: '800' },
  sectionAction: { color: colors.primary, fontSize: 14, fontWeight: '800' },
  statusPill: { alignSelf: 'flex-start', borderRadius: 99, paddingHorizontal: 10, paddingVertical: 6 },
  statusPillprimary: { backgroundColor: colors.primarySoft },
  statusPillsuccess: { backgroundColor: colors.successSoft },
  statusPillorange: { backgroundColor: colors.orangeWash },
  statusPillblue: { backgroundColor: colors.blueWash },
  statusPillneutral: { backgroundColor: colors.subtle },
  statusPillText: { fontSize: 13, fontWeight: '800' },
  statusPillTextprimary: { color: colors.primaryPressed },
  statusPillTextsuccess: { color: colors.success },
  statusPillTextorange: { color: colors.warning },
  statusPillTextblue: { color: colors.primary },
  statusPillTextneutral: { color: colors.muted },
  bottomNav: { backgroundColor: colors.surface, borderColor: colors.border, borderTopWidth: 1, flexDirection: 'row', paddingBottom: 7, paddingHorizontal: 6, paddingTop: 8 },
  navItem: { alignItems: 'center', borderRadius: 14, flex: 1, justifyContent: 'center', minHeight: 56 },
  navItemActive: { backgroundColor: colors.primarySoft },
  navPressed: { opacity: 0.7 },
  navLabel: { color: colors.faint, fontSize: 11, fontWeight: '700', marginTop: 2 },
  navLabelActive: { color: colors.primaryPressed },
});
