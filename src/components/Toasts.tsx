import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, F, MOTION, R, T, TOUCH_TARGET, alpha, shadow } from '../theme';
import { useUI } from '../state/uiStore';

const ICON = { ok: 'checkmark', info: 'information-circle', warn: 'notifications', err: 'close' } as const;
const COLOR = { ok: C.success, info: C.info, warn: C.accent, err: C.danger };

export default function Toasts() {
  const toasts = useUI((s) => s.toasts);
  const dismiss = useUI((s) => s.dismiss);
  const insets = useSafeAreaInsets();
  if (!toasts.length) return null;

  return (
    <View pointerEvents="box-none" style={[ts.wrap, { bottom: insets.bottom + 78 }]}>
      {toasts.map((t) => (
        <Animated.View key={t.id} entering={FadeInDown.duration(MOTION.fade)} exiting={FadeOutDown.duration(MOTION.fade)} style={ts.toast}>
          <View style={[ts.icon, { backgroundColor: alpha(COLOR[t.kind], 0.15) }]}>
            <Ionicons name={ICON[t.kind]} size={15} color={COLOR[t.kind]} />
          </View>
          <Text style={[T.body, { flex: 1, fontSize: 13.5 }]}>{t.msg}</Text>
          {!!t.actionLabel && (
            <Pressable onPress={() => { t.onAction?.(); dismiss(t.id); }} style={ts.action}>
              <Text style={{ fontFamily: F.bodyB, fontSize: 13, color: C.brand }}>{t.actionLabel}</Text>
            </Pressable>
          )}
          <Pressable onPress={() => dismiss(t.id)} hitSlop={TOUCH_TARGET - 15} accessibilityRole="button" accessibilityLabel="Fechar aviso">
            <Ionicons name="close" size={15} color={C.dim} />
          </Pressable>
        </Animated.View>
      ))}
    </View>
  );
}

const ts = StyleSheet.create({
  wrap: { position: 'absolute', left: 14, right: 14, alignItems: 'center', gap: 8, zIndex: 200 },
  toast: { flexDirection: 'row', alignItems: 'center', gap: 11, width: '100%', maxWidth: 440, backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: R.md, padding: 12, ...shadow },
  icon: { width: 28, height: 28, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  action: { minHeight: TOUCH_TARGET, paddingHorizontal: 10, justifyContent: 'center', borderRadius: 8 },
});