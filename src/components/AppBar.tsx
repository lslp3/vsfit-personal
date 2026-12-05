import React from 'react';
import { Image, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, F, R, TOUCH_TARGET } from '../theme';
import { useBrandTheme } from '../hooks/useBrandTheme';
import { Avatar, Row } from './ui';
import BrandIdentity from './BrandIdentity';

export type AppBarVariant = 'brand' | 'action' | 'back';

export interface AppBarAction {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
}

interface Props {
  variant: AppBarVariant;
  title?: string;
  onBack?: () => void;
  action?: AppBarAction;
  onMessages?: () => void;
  onProgress?: () => void;
  onSound?: () => void;
  soundOn?: boolean;
  identity?: { name: string; id: string; avatarUrl?: string | null };
  showIdentity?: boolean;
  notificationBadge?: boolean;
  transparent?: boolean;
  /** Reduz a altura da variante brand nas telas de Início, aproximando o Figma. */
  compact?: boolean;
}

function BarButton({
  name, label, onPress, color = C.mut, badge, brandColor = C.brand, bare = false,
}: {
  name: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  color?: string;
  badge?: boolean;
  brandColor?: string;
  bare?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
      style={({ pressed, hovered, focused }: any) => [
        bare ? styles.bareButton : styles.button,
        { opacity: pressed ? 0.7 : 1 },
        !bare && hovered && { backgroundColor: C.input },
        !bare && focused && { borderColor: brandColor },
      ]}
    >
      <Ionicons name={name} size={24} color={badge ? brandColor : color} />
      {badge ? <View style={[styles.badge, { backgroundColor: brandColor }]} /> : null}
    </Pressable>
  );
}

/** AppBar contextual do Figma: marca, titulo com acao e retorno de tela secundaria. */
export default function AppBar({
  variant,
  title,
  onBack,
  action,
  onMessages,
  onProgress,
  onSound,
  soundOn,
  identity,
  showIdentity,
  notificationBadge,
  transparent = false,
  compact,
}: Props) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const showWordmark = width >= 600;
  const { primary, secondary, brandName } = useBrandTheme();

  return (
    <View style={[styles.bar, transparent && styles.transparent, { backgroundColor: transparent ? 'transparent' : secondary }, {
      paddingTop: insets.top + (compact ? 4 : 8),
      paddingBottom: compact ? 6 : 10,
      paddingHorizontal: 16,
      minHeight: (compact ? 44 : 56) + insets.top,
    }]}>
      {variant === 'brand' ? (
        <>
          <Row gap={8} style={{ minWidth: 0 }}>
            <BrandIdentity size={46} textSize={showWordmark ? 20 : 18} />
          </Row>
          <View style={styles.spacer} />
          {onProgress ? <BarButton name="stats-chart-outline" label="Abrir evolução" onPress={onProgress} brandColor={primary} /> : null}
          {onMessages ? <BarButton name="notifications-outline" label="Abrir mensagens" onPress={onMessages} badge={notificationBadge} brandColor={primary} bare /> : null}
          {onSound ? (
            <BarButton
              name={soundOn ? 'volume-high-outline' : 'volume-mute-outline'}
              label={soundOn ? 'Silenciar sons' : 'Ativar sons'}
              onPress={onSound}
              brandColor={primary}
            />
          ) : null}
          {showIdentity && identity ? (
            identity.avatarUrl ? (
              <Image source={{ uri: identity.avatarUrl }} style={styles.identityImage} resizeMode="cover" />
            ) : (
              <Avatar name={identity.name} id={identity.id} size={38} />
            )
          ) : null}
        </>
      ) : null}

      {variant === 'action' ? (
        <>
          <Text style={styles.title} numberOfLines={1}>{title ?? brandName ?? 'VSFIT Personal'}</Text>
          <View style={styles.spacer} />
          {action ? <BarButton name={action.icon} label={action.label} onPress={action.onPress} color={primary} brandColor={primary} /> : null}
        </>
      ) : null}

      {variant === 'back' ? (
        <>
          <BarButton name="arrow-back" label="Voltar" onPress={onBack ?? (() => {})} color={C.tx} brandColor={primary} />
          <Text style={[styles.title, styles.backTitle]} numberOfLines={1}>{title ?? ''}</Text>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingBottom: 10,
    backgroundColor: C.background,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
  },
  transparent: { borderBottomWidth: 0 },
  spacer: { flex: 1 },
  button: {
    width: TOUCH_TARGET,
    height: TOUCH_TARGET,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: R.md,
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.border,
  },
  bareButton: {
    width: TOUCH_TARGET,
    height: TOUCH_TARGET,
    alignItems: 'center',
    justifyContent: 'center',
  },
  identityImage: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: C.border,
  },
  badge: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: C.brand,
  },
  title: { fontFamily: F.disp, fontSize: 22, color: C.tx, flexShrink: 1 },
  backTitle: { marginLeft: 4 },
});
