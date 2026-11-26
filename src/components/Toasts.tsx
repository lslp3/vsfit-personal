import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, F, R, T, alpha, shadow } from '../theme';
import { useUI } from '../state/uiStore';

const ICON = { ok: 'checkmark', info: 'information-circle', warn: 'notifications', err: 'close' } as const;
const COLOR = { ok: C.green, info: C.blue, warn: C.orange, err: C.red };

export default function Toasts() {
  const toasts = useUI((s) => s.toasts);
  const dismiss = useUI((s) => s.dismiss);
  const insets = useSafeAreaInsets();
  if (!toasts.length) return null;

  return (
    <View pointerEvents="box-none" style={[ts.wrap, { bottom: insets.bottom + 78 }]}>
      {toasts.map((t) => (
        <Animated.View key={t.id} entering={FadeInDown.duration(280)} exiting={FadeOutDown.duration(220)} style={ts.toast}>
          <View style={[ts.icon, { backgroundColor: alpha(COLOR[t.kind], 0.15) }]}>
            <Ionicons name={ICON[t.kind]} size={15} color={COLOR[t.kind]} />
          </View>
          <Text style={[T.body, { flex: 1, fontSize: 13.5 }]}>{t.msg}</Text>
          {!!t.actionLabel && (
            <Pressable onPress={() => { t.onAction?.(); dismiss(t.id); }} style={ts.action}>
              <Text style={{ fontFamily: F.bodyB, fontSize: 13, color: C.volt }}>{t.actionLabel}</Text>
            </Pressable>
          )}
          <Pressable onPress={() => dismiss(t.id)} hitSlop={8}>
            <Ionicons name="close" size={15} color={C.dim} />
          </Pressable>
        </Animated.View>
      ))}
    </View>
  );
}

const ts = StyleSheet.create({
  wrap: { position: 'absolute', left: 14, right: 14, alignItems: 'center', gap: 8, zIndex: 200 },
  toast: { flexDirection: 'row', alignItems: 'center', gap: 11, width: '100%', maxWidth: 440, backgroundColor: C.s3, borderWidth: 1, borderColor: C.line2, borderRadius: R.md, padding: 12, ...shadow },
  icon: { width: 28, height: 28, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  action: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
});