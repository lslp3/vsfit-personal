import React from 'react';
import { Platform, View, Text, Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { C, F, R, T } from '../theme';
import { haptic } from '../services/native';

interface Route {
  name: string;
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
}

interface Props {
  routes: Route[];
  active: string;
  onNavigate: (name: string) => void;
}

export function BottomNav({ routes, active, onNavigate }: Props) {
  return (
    <View style={styles.bar}>
      {routes.map((r) => {
        const isActive = r.name === active;
        return (
          <Pressable
            key={r.name}
            onPress={() => { haptic.tap(); onNavigate(r.name); }}
            style={styles.btn}
          >
            <Ionicons name={r.icon} size={20} color={isActive ? C.orange : C.dim} />
            <Text style={[styles.label, isActive && styles.labelActive]}>{r.label}</Text>
            {isActive && <View style={styles.dot} />}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    borderTopColor: C.line,
    borderTopWidth: 1,
    paddingBottom: 8,
    paddingTop: 8,
  },
  btn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 6,
  },
  label: {
    fontFamily: F.bodyS,
    fontSize: Platform.select({ android: 11.5, default: 10.5 }),
    color: C.dim,
  },
  labelActive: {
    color: C.orange,
  },
  dot: {
    position: 'absolute',
    top: 2,
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: C.orange,
  },
});
