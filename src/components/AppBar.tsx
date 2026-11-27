import React from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, F, R, TOUCH_TARGET } from '../theme';
import { Avatar, Row } from './ui';
import Logo from './Logo';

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
  identity?: { name: string; id: string };
  showIdentity?: boolean;
  notificationBadge?: boolean;
  /** Reduz a altura da variante brand nas telas de Início, aproximando o Figma. */
  compact?: boolean;
}

function BarButton({
  name, label, onPress, color = C.mut, badge,
}: {
  name: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  color?: string;
  badge?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
      style={({ pressed, hovered, focused }: any) => [
        styles.button,
        { opacity: pressed ? 0.7 : 1, backgroundColor: hovered ? C.input : C.card },
        focused && { borderColor: C.brand },
      ]}
    >
      <Ionicons name={name} size={24} color={badge ? C.brand : color} />
      {badge ? <View style={styles.badge} /> : null}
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
  compact,
}: Props) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const showWordmark = width >= 600;

  return (
    <View style={[styles.bar, {
      paddingTop: insets.top + (compact ? 4 : 8),
      paddingBottom: compact ? 6 : 10,
      paddingHorizontal: width >= 390 ? 24 : 16,
      minHeight: (compact ? 44 : 56) + insets.top,
    }]}>
      {variant === 'brand' ? (
        <>
          <Row gap={8} style={{ minWidth: 0 }}>
            <Logo size={40} />
            {showWordmark ? (
              <Text style={styles.wordmark} numberOfLines={1}>
                <Text style={{ color: C.orange }}>VSFIT</Text>
                <Text style={{ color: C.tx }}> Personal</Text>
              </Text>
            ) : null}
          </Row>
          <View style={styles.spacer} />
          {onProgress ? <BarButton name="stats-chart-outline" label="Abrir evolução" onPress={onProgress} /> : null}
          {onMessages ? <BarButton name="notifications-outline" label="Abrir mensagens" onPress={onMessages} badge={notificationBadge} /> : null}
          {onSound ? (
            <BarButton
              name={soundOn ? 'volume-high-outline' : 'volume-mute-outline'}
              label={soundOn ? 'Silenciar sons' : 'Ativar sons'}
              onPress={onSound}
            />
          ) : null}
          {showIdentity && identity ? <Avatar name={identity.name} id={identity.id} size={38} /> : null}
        </>
      ) : null}

      {variant === 'action' ? (
        <>
          <Text style={styles.title} numberOfLines={1}>{title ?? 'VSFIT Personal'}</Text>
          <View style={styles.spacer} />
          {action ? <BarButton name={action.icon} label={action.label} onPress={action.onPress} color={C.orange} /> : null}
        </>
      ) : null}

      {variant === 'back' ? (
        <>
          <BarButton name="arrow-back" label="Voltar" onPress={onBack ?? (() => {})} color={C.tx} />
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
  badge: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: C.brand,
  },
  wordmark: { fontFamily: F.dispX, fontSize: 17, letterSpacing: 0.4 },
  title: { fontFamily: F.disp, fontSize: 22, color: C.tx, flexShrink: 1 },
  backTitle: { marginLeft: 4 },
});
