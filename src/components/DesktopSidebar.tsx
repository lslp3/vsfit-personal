import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { C, F, R } from '../theme';
import Logo from './Logo';

export interface SidebarRoute {
  name: string;
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
}

interface Props {
  routes: SidebarRoute[];
  active: string | null;
  onNavigate: (name: string) => void;
}

/**
 * Menu lateral fixo exibido apenas no layout desktop.
 * Substitui a barra de abas inferior, mantendo os mesmos ícones e nomes.
 */
export default function DesktopSidebar({ routes, active, onNavigate }: Props) {
  return (
    <View style={styles.root}>
      <View style={styles.brand}>
        <Logo size={46} />
        <Text style={styles.wordmark} numberOfLines={1}>
          <Text style={styles.wordmarkBrand}>VSFIT</Text>
          <Text style={styles.wordmarkRest}> Personal</Text>
        </Text>
      </View>

      <View style={styles.nav}>
        {routes.map((route) => {
          const isActive = route.name === active;
          return (
            <Pressable
              key={route.name}
              onPress={() => onNavigate(route.name)}
              accessibilityRole="button"
              accessibilityState={{ selected: isActive }}
              accessibilityLabel={route.label}
              style={({ pressed, hovered }: any) => [
                styles.item,
                isActive && styles.itemActive,
                hovered && !isActive && styles.itemHover,
                pressed && styles.itemPressed,
              ]}
            >
              <View style={[styles.accent, isActive && styles.accentActive]} />
              <Ionicons
                name={route.icon}
                size={21}
                color={isActive ? C.orange : C.mut}
              />
              <Text style={[styles.label, isActive && styles.labelActive]} numberOfLines={1}>
                {route.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.footer}>
        <Text style={styles.footerLabel}>VSFIT Personal</Text>
        <Text style={styles.footerHint}>Sistema web</Text>
      </View>
    </View>
  );
}

const SIDEBAR_WIDTH = 244;

const styles = StyleSheet.create({
  root: {
    width: SIDEBAR_WIDTH,
    flexShrink: 0,
    height: '100%',
    backgroundColor: C.s1,
    borderRightWidth: 1,
    borderRightColor: C.border,
    paddingHorizontal: 14,
    paddingTop: 20,
    paddingBottom: 18,
  },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 8,
    paddingBottom: 18,
  },
  wordmark: {
    fontFamily: F.disp,
    fontSize: 18,
    letterSpacing: 0.3,
  },
  wordmarkBrand: { color: C.orange },
  wordmarkRest: { color: C.tx },
  nav: {
    flex: 1,
    gap: 4,
    paddingTop: 6,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 46,
    paddingHorizontal: 12,
    borderRadius: R.md,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  itemActive: {
    backgroundColor: 'rgba(232, 17, 45, 0.14)',
    borderColor: 'rgba(232, 17, 45, 0.32)',
  },
  itemHover: {
    backgroundColor: C.s2,
  },
  itemPressed: { opacity: 0.85 },
  accent: {
    position: 'absolute',
    left: 0,
    top: 10,
    bottom: 10,
    width: 3,
    borderRadius: 2,
    backgroundColor: 'transparent',
  },
  accentActive: { backgroundColor: C.orange },
  label: {
    flex: 1,
    minWidth: 0,
    color: C.mut,
    fontFamily: F.bodyM,
    fontSize: 14,
  },
  labelActive: {
    color: C.tx,
    fontFamily: F.bodyS,
  },
  footer: {
    borderTopWidth: 1,
    borderTopColor: C.border,
    paddingTop: 14,
    paddingHorizontal: 8,
  },
  footerLabel: {
    color: C.tx,
    fontFamily: F.bodyS,
    fontSize: 12,
  },
  footerHint: {
    color: C.dim,
    fontFamily: F.body,
    fontSize: 12,
    marginTop: 2,
  },
});
