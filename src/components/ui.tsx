import React from 'react';
import {
  ActivityIndicator, Pressable, ScrollView, StyleProp, StyleSheet, Text, TextInput,
  TextStyle, View, ViewStyle, Platform, Switch as RNSwitch, useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from './LinearGradient';
import { C, F, R, S, T, alpha, avatarHue, glow, initials, shadow } from '../theme';
import { TECHS } from '../domain/library';
import { Technique } from '../domain/types';
import { haptic } from '../services/native';

export const Row = ({ children, gap = S.sm, style, ...rest }: { children?: React.ReactNode; gap?: number; style?: StyleProp<ViewStyle> } & any) => (
  <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, style]} {...rest}>{children}</View>
);

export const Spacer = () => <View style={{ flex: 1 }} />;

export function Card({ children, style, onPress, accent }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; accent?: string }) {
  const body = (
    <View style={[st.card, accent ? { borderColor: alpha(accent, 0.34) } : null, style]}>{children}</View>
  );
  if (!onPress) return body;
  return (
    <Pressable onPress={() => { haptic.tap(); onPress(); }} style={({ pressed }) => [{ opacity: pressed ? 0.86 : 1, transform: [{ scale: pressed ? 0.995 : 1 }] }]}>
      {body}
    </Pressable>
  );
}

type BtnVariant = 'solid' | 'ghost' | 'danger' | 'orange' | 'green' | 'quiet';
export function Btn({
  label, onPress, icon, variant = 'solid', size = 'md', disabled, full, style, color,
}: {
  label: string; onPress?: () => void; icon?: keyof typeof Ionicons.glyphMap;
  variant?: BtnVariant; size?: 'sm' | 'md' | 'lg'; disabled?: boolean; full?: boolean;
  style?: StyleProp<ViewStyle>; color?: string;
}) {
  const pad = size === 'sm' ? 8 : size === 'lg' ? 16 : 12;
  const fs = size === 'sm' ? 12.5 : size === 'lg' ? 16 : 14;
  const grad = variant === 'orange' || variant === 'green';
    const textColor = grad ? (variant === 'green' ? C.bg : C.tx)
      : variant === 'danger' ? C.red : variant === 'solid' ? C.bg : C.tx;
  const bg = variant === 'solid' ? (color ?? C.volt) : variant === 'danger' ? alpha(C.red, 0.08) : variant === 'quiet' ? 'transparent' : C.s2;

  const inner = (
    <Row gap={7} style={{ justifyContent: 'center' }}>
      {icon && <Ionicons name={icon} size={fs + 3} color={textColor} />}
      <Text style={[{ fontFamily: grad ? F.dispX : F.bodyS, fontSize: fs, color: textColor, letterSpacing: grad ? 0.4 : 0 }, grad && { textTransform: 'uppercase' }]} numberOfLines={1}>
        {label}
      </Text>
    </Row>
  );

  return (
    <Pressable
      disabled={disabled}
      onPress={() => { haptic.tap(); onPress?.(); }}
      style={({ pressed }) => [
        {
          borderRadius: R.md, paddingVertical: pad, paddingHorizontal: size === 'sm' ? 12 : 18,
          opacity: disabled ? 0.4 : pressed ? 0.9 : 1,
          transform: [{ scale: pressed ? 0.98 : 1 }],
          borderWidth: grad ? 0 : 1,
          borderColor: variant === 'danger' ? alpha(C.red, 0.36) : variant === 'quiet' ? 'transparent' : C.line2,
          backgroundColor: grad ? 'transparent' : bg,
          overflow: 'hidden', alignSelf: full ? 'stretch' : 'flex-start',
        },
        grad ? glow(variant === 'green' ? C.green : C.orange) : null,
        style,
      ]}
    >
      {grad ? (
        <LinearGradient
          colors={variant === 'green' ? [C.green, C.hot] : [C.orange, C.hot]}
          style={StyleSheet.absoluteFill}
          start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
        />
      ) : null}
      {inner}
    </Pressable>
  );
}

export function IconBtn({ name, onPress, color = C.mut, size = 38, badge }: { name: keyof typeof Ionicons.glyphMap; onPress?: () => void; color?: string; size?: number; badge?: boolean }) {
  return (
    <Pressable
      onPress={() => { haptic.tap(); onPress?.(); }}
      style={({ pressed }) => [{
        width: size, height: size, borderRadius: R.sm + 1, alignItems: 'center', justifyContent: 'center',
        backgroundColor: C.s1, borderWidth: 1, borderColor: badge ? alpha(C.orange, 0.4) : C.line,
        opacity: pressed ? 0.7 : 1,
      }]}
    >
      <Ionicons name={name} size={size * 0.46} color={badge ? C.orange : color} />
    </Pressable>
  );
}

export function Chip({ label, color = C.mut, icon, filled }: { label: string; color?: string; icon?: keyof typeof Ionicons.glyphMap; filled?: boolean }) {
  return (
    <Row gap={5} style={{
      paddingVertical: 4, paddingHorizontal: 10, borderRadius: R.pill,
      borderWidth: 1, borderColor: alpha(color, 0.34), backgroundColor: filled ? alpha(color, 0.14) : alpha(color, 0.07),
    }}>
      {icon && <Ionicons name={icon} size={11} color={color} />}
      <Text style={{ fontFamily: F.bodyS, fontSize: 11.5, color }}>{label}</Text>
    </Row>
  );
}

/** Assinatura visual de cada técnica — barras que mostram o "formato" do esforço. */
export function TechSig({ tech, w = 34 }: { tech: Technique; w?: number }) {
  const c = TECHS[tech].color;
  const h = w * 0.45;
  const bar = (x: number, y: number, bw: number, bh: number, o = 1, key?: string) => (
    <View key={key ?? `${x}-${y}`} style={{ position: 'absolute', left: x * w, top: y * h, width: bw * w, height: bh * h, backgroundColor: alpha(c, o), borderRadius: 2 }} />
  );
  const shapes: Record<Technique, React.ReactNode> = {
    normal: <>{bar(0.05, 0.2, 0.2, 0.7)}{bar(0.38, 0.2, 0.2, 0.7)}{bar(0.72, 0.2, 0.2, 0.7)}</>,
    drop: <>{bar(0.08, 0.1, 0.23, 0.8)}{bar(0.36, 0.35, 0.23, 0.55, 0.55)}{bar(0.64, 0.6, 0.23, 0.3, 0.8)}</>,
    rp: <>{bar(0.04, 0.1, 0.27, 0.8)}{bar(0.4, 0.72, 0.05, 0.08)}{bar(0.5, 0.72, 0.05, 0.08)}{bar(0.6, 0.45, 0.14, 0.45, 0.75)}{bar(0.8, 0.45, 0.14, 0.45, 0.75)}</>,
    bi: <>{bar(0.12, 0.1, 0.2, 0.65)}{bar(0.38, 0.1, 0.2, 0.65, 0.55)}{bar(0.12, 0.85, 0.46, 0.09)}</>,
    iso: <>{bar(0.06, 0.4, 0.86, 0.24)}{bar(0.04, 0.2, 0.06, 0.64)}{bar(0.9, 0.2, 0.06, 0.64)}</>,
    amrap: <>{bar(0.08, 0.65, 0.14, 0.25, 0.5)}{bar(0.29, 0.45, 0.14, 0.45, 0.7)}{bar(0.5, 0.25, 0.14, 0.65)}{bar(0.71, 0.05, 0.14, 0.85)}</>,
  };
  return <View style={{ width: w, height: h }}>{shapes[tech]}</View>;
}

export function TechBadge({ tech, small }: { tech: Technique; small?: boolean }) {
  const t = TECHS[tech];
  return (
    <Row gap={6} style={{ paddingVertical: 4, paddingHorizontal: 9, borderRadius: R.sm - 2, borderWidth: 1, borderColor: alpha(t.color, 0.34), backgroundColor: alpha(t.color, 0.08) }}>
      <TechSig tech={tech} w={small ? 26 : 32} />
      <Text style={{ fontFamily: F.bodyS, fontSize: 11, color: t.color }}>{t.short}</Text>
    </Row>
  );
}

export function Avatar({ name, id, size = 38 }: { name: string; id: string; size?: number }) {
  const c = avatarHue(id);
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.3, backgroundColor: alpha(c, 0.16), borderWidth: 1, borderColor: alpha(c, 0.35), alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontFamily: F.disp, fontSize: size * 0.34, color: c }}>{initials(name)}</Text>
    </View>
  );
}

export function Kicker({ children, color }: { children: React.ReactNode; color?: string }) {
  return <Text style={[T.kicker, color ? { color } : null]}>{children}</Text>;
}

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 6, flex: 1 }}>
      <Text style={T.label}>{label}</Text>
      {children}
    </View>
  );
}

export function Input(props: React.ComponentProps<typeof TextInput>) {
  const [focus, setFocus] = React.useState(false);
  return (
    <TextInput
      placeholderTextColor={C.dim}
      {...props}
      onFocus={(e) => { setFocus(true); props.onFocus?.(e); }}
      onBlur={(e) => { setFocus(false); props.onBlur?.(e); }}
      style={[st.input, focus && { borderColor: C.orange }, props.style]}
    />
  );
}

export function Select<T extends string>({ value, options, onChange, placeholder }: { value: T | ''; options: { value: T; label: string }[]; onChange: (v: T) => void; placeholder?: string }) {
  const [open, setOpen] = React.useState(false);
  const current = options.find((o) => o.value === value);
  return (
    <View>
      <Pressable onPress={() => setOpen((v) => !v)} style={[st.input, { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }]}>
        <Text style={{ color: current ? C.tx : C.dim, fontFamily: F.body, fontSize: 14, flex: 1 }} numberOfLines={1}>
          {current?.label ?? placeholder ?? 'Selecionar'}
        </Text>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={15} color={C.mut} />
      </Pressable>
      {open && (
        <View style={st.selectList}>
          <ScrollView style={{ maxHeight: 220 }} nestedScrollEnabled>
            {options.map((o) => (
              <Pressable
                key={o.value}
                onPress={() => { onChange(o.value); setOpen(false); haptic.phase(); }}
                style={({ pressed }) => [st.selectRow, pressed && { backgroundColor: C.s3 }, o.value === value && { backgroundColor: alpha(C.orange, 0.1) }]}
              >
                <Text style={{ fontFamily: o.value === value ? F.bodyS : F.body, fontSize: 13.5, color: o.value === value ? C.orange : C.tx }}>{o.label}</Text>
                {o.value === value && <Ionicons name="checkmark" size={15} color={C.orange} />}
              </Pressable>
            ))}
          </ScrollView>
        </View>
      )}
    </View>
  );
}

export function Stepper({ value, onChange, step = 1, min = 0, max = 999, suffix, decimals = 0, width }: {
  value: number; onChange: (v: number) => void; step?: number; min?: number; max?: number; suffix?: string; decimals?: number; width?: number;
}) {
  const set = (d: number) => onChange(Math.min(max, Math.max(min, Math.round((value + d) * 100) / 100)));
  return (
    <Row gap={8} style={{ justifyContent: 'space-between', width }}>
      <Pressable onPress={() => set(-step)} style={({ pressed }) => [st.stepBtn, pressed && { borderColor: C.orange, transform: [{ scale: 0.92 }] }]}>
        <Ionicons name="remove" size={19} color={C.tx} />
      </Pressable>
      <Text style={{ fontFamily: F.monoB, fontSize: 22, color: C.tx, minWidth: 56, textAlign: 'center' }}>
        {value.toLocaleString('pt-BR', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}
        {suffix ? <Text style={{ fontSize: 12, color: C.dim, fontFamily: F.mono }}> {suffix}</Text> : null}
      </Text>
      <Pressable onPress={() => set(step)} style={({ pressed }) => [st.stepBtn, pressed && { borderColor: C.orange, transform: [{ scale: 0.92 }] }]}>
        <Ionicons name="add" size={19} color={C.tx} />
      </Pressable>
    </Row>
  );
}

export function Toggle({ value, onChange, label, icon }: { value: boolean; onChange: (v: boolean) => void; label: string; icon?: keyof typeof Ionicons.glyphMap }) {
  return (
    <Row gap={12} style={st.toggleRow}>
      {icon && <Ionicons name={icon} size={18} color={C.mut} />}
      <Text style={{ fontFamily: F.bodyM, fontSize: 14, color: C.tx, flex: 1 }}>{label}</Text>
      {Platform.OS === 'web' ? (
        <Pressable onPress={() => onChange(!value)} style={[st.webSwitch, value && { backgroundColor: alpha(C.orange, 0.25), borderColor: C.orange }]}>
          <View style={[st.webKnob, value && { left: 21, backgroundColor: C.orange }]} />
        </Pressable>
      ) : (
        <RNSwitch
          value={value} onValueChange={onChange}
          trackColor={{ false: C.s3, true: alpha(C.orange, 0.4) }}
          thumbColor={value ? C.orange : C.dim}
          ios_backgroundColor={C.s3}
        />
      )}
    </Row>
  );
}

export function Meter({ value, color = C.orange, height = 5 }: { value: number; color?: string; height?: number }) {
  return (
    <View style={{ height, borderRadius: R.pill, backgroundColor: 'rgba(255,255,255,0.08)', overflow: 'hidden', flex: 1 }}>
      <View style={{ width: `${Math.max(0, Math.min(100, value))}%`, height: '100%', backgroundColor: color, borderRadius: R.pill }} />
    </View>
  );
}

export function Stat({ label, value, icon, color, hint }: { label: string; value: string | number; icon: keyof typeof Ionicons.glyphMap; color: string; hint?: string }) {
  return (
    <Card style={{ flex: 1, minWidth: 150 }}>
      <View style={{ width: 40, height: 40, borderRadius: R.sm + 2, backgroundColor: alpha(color, 0.14), alignItems: 'center', justifyContent: 'center', marginBottom: 14 }}>
        <Ionicons name={icon} size={20} color={color} />
      </View>
      <Text style={T.num}>{value}</Text>
      <Text style={[T.label, { marginTop: 7 }]}>{label}</Text>
      {!!hint && <Text style={[T.small, { marginTop: 8, fontSize: 12 }]}>{hint}</Text>}
    </Card>
  );
}

export function Empty({ icon = 'barbell-outline', title, body, action }: { icon?: keyof typeof Ionicons.glyphMap; title: string; body?: string; action?: React.ReactNode }) {
  return (
    <View style={{ alignItems: 'center', paddingVertical: 44, paddingHorizontal: 20, gap: 10 }}>
      <View style={{ width: 54, height: 54, borderRadius: R.lg, backgroundColor: C.s2, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={icon} size={24} color={C.dim} />
      </View>
      <Text style={[T.h3, { textAlign: 'center' }]}>{title}</Text>
      {!!body && <Text style={[T.small, { textAlign: 'center', maxWidth: 320 }]}>{body}</Text>}
      {action}
    </View>
  );
}

export function Loader({ label }: { label?: string }) {
  return (
    <View style={{ padding: 40, alignItems: 'center', gap: 12 }}>
      <ActivityIndicator color={C.orange} />
      {!!label && <Text style={T.small}>{label}</Text>}
    </View>
  );
}

export function SectionHead({ title, right }: { title: string; right?: React.ReactNode }) {
  return (
    <Row style={{ justifyContent: 'space-between', marginTop: S.xl, marginBottom: S.md, flexWrap: 'wrap' }}>
      <Text style={T.h2}>{title}</Text>
      {right}
    </Row>
  );
}

export function Screen({ children, pad = true }: { children: React.ReactNode; pad?: boolean }) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  // Grid do Figma: 16px em telas de 360px, 24px em 390px e 428px.
  const gutter = width >= 390 ? 24 : 16;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: C.bg }}
      contentContainerStyle={{
        paddingHorizontal: pad ? gutter : 0,
        paddingTop: pad ? S.lg : 0,
        // Respeita o home indicator sem empurrar o conteudo para baixo do header global.
        paddingBottom: Math.max(48, insets.bottom + 24),
        maxWidth: 1100,
        width: '100%',
        alignSelf: 'center',
      }}
      showsVerticalScrollIndicator={false}
    >
      {children}
    </ScrollView>
  );
}

export const st = StyleSheet.create({
  card: { backgroundColor: C.s1, borderWidth: 1, borderColor: C.line, borderRadius: R.lg, padding: S.lg },
  input: { backgroundColor: C.s2, borderWidth: 1, borderColor: C.line2, borderRadius: R.sm + 1, paddingVertical: 11, paddingHorizontal: 13, color: C.tx, fontFamily: F.body, fontSize: 14 },
  selectList: { marginTop: 6, backgroundColor: C.s2, borderWidth: 1, borderColor: C.line2, borderRadius: R.sm + 1, overflow: 'hidden', ...shadow },
  selectRow: { paddingVertical: 11, paddingHorizontal: 13, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: C.line },
  stepBtn: { width: 44, height: 44, borderRadius: R.sm + 2, backgroundColor: C.s2, borderWidth: 1, borderColor: C.line2, alignItems: 'center', justifyContent: 'center' },
  toggleRow: { backgroundColor: C.s2, borderWidth: 1, borderColor: C.line, borderRadius: R.md, paddingVertical: 12, paddingHorizontal: 14 },
  webSwitch: { width: 44, height: 25, borderRadius: R.pill, backgroundColor: C.s3, borderWidth: 1, borderColor: C.line2 },
  webKnob: { position: 'absolute', top: 2, left: 2, width: 19, height: 19, borderRadius: R.pill, backgroundColor: C.dim },
});