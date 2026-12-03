import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { alpha, C, F, R } from '../theme';
import { useBrandTheme } from '../hooks/useBrandTheme';
import BrandIdentity from './BrandIdentity';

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
  const { primary, brandName } = useBrandTheme();
  return (
    <View style={styles.root}>
      <View style={styles.brand}>
        <BrandIdentity size={40} textSize={16} />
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
                isActive && { backgroundColor: alpha(primary, 0.14), borderColor: alpha(primary, 0.32) },
                hovered && !isActive && styles.itemHover,
                pressed && styles.itemPressed,
              ]}
            >
              <View style={[styles.accent, isActive && { backgroundColor: primary }]} />
              <Ionicons
                name={route.icon}
                size={21}
                color={isActive ? primary : C.mut}
              />
              <Text style={[styles.label, isActive && styles.labelActive]} numberOfLines={1}>
                {route.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.footer}>
        <Text style={styles.footerLabel}>{brandName || 'VSFIT Personal'}</Text>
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
