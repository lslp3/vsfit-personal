import React from 'react';
import {
  ActivityIndicator, Pressable, ScrollView, StyleProp, StyleSheet, Text, TextInput,
  TextStyle, View, ViewStyle, Platform, Switch as RNSwitch,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { C, CARD_BORDER, F, GRID, R, S, T, TOUCH_TARGET, alpha, avatarHue, initials, shadow } from '../theme';
import { useBrandTheme } from '../hooks/useBrandTheme';
import { TECHS } from '../domain/library';
import { Technique } from '../domain/types';
import { haptic } from '../services/native';
import { useIsDesktop } from '../hooks/useIsDesktop';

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

type BtnVariant = 'primary' | 'secondary' | 'solid' | 'danger' | 'ghost' | 'orange' | 'green' | 'quiet';

/**
 * Matriz homologada da Sprint 3:Primary/solid/orange	são sólidos em #E8112D,
 * com hover #FF3B4E quando aplicável; green permanece sólido em #22C55E.
 * Textos usam capitalização natural — nenhum CTA é forçado para caixa alta.
 */
export function Btn({
  label, onPress, icon, iconRight, variant = 'solid', size = 'md',
  disabled, loading, full, style, color,
}: {
  label: string; onPress?: () => void; icon?: keyof typeof Ionicons.glyphMap;
  iconRight?: keyof typeof Ionicons.glyphMap; variant?: BtnVariant;
  size?: 'sm' | 'md' | 'lg'; disabled?: boolean; loading?: boolean; full?: boolean;
  style?: StyleProp<ViewStyle>; color?: string;
}) {
  const { primary } = useBrandTheme();
  const pad = size === 'sm' ? 8 : size === 'lg' ? 16 : 12;
  const fs = size === 'sm' ? 12.5 : size === 'lg' ? 16 : 14;
  const isBrand = variant === 'primary' || variant === 'solid' || variant === 'orange';
  const isGreen = variant === 'green';
  const solid = isBrand || isGreen;
  const isDanger = variant === 'danger';
  const isQuiet = variant === 'ghost' || variant === 'quiet';
  const inactive = disabled || loading;

  const solidColor = isGreen ? C.success : (color ?? primary);
  const textColor = isGreen ? C.bg : solid ? C.tx : isDanger ? C.danger : C.tx;
  const bg = solid ? solidColor
    : variant === 'secondary' ? (color ?? C.input)
      : isDanger ? alpha(C.danger, 0.08) : 'transparent';
  const borderColor = isDanger ? alpha(C.danger, 0.36)
    : isQuiet ? 'transparent'
      : solid ? 'transparent' : C.border;

  const inner = (
    <Row gap={7} style={{ justifyContent: 'center' }}>
      {icon && !loading ? <Ionicons name={icon} size={fs + 3} color={textColor} /> : null}
      <Text
        style={{
          fontFamily: solid ? F.dispS : F.bodyS,
          fontSize: fs,
          color: textColor,
          letterSpacing: 0,
          textTransform: 'none',
          opacity: loading ? 0 : 1,
        }}
        numberOfLines={1}
      >
        {label}
      </Text>
      {iconRight && !loading ? <Ionicons name={iconRight} size={fs + 3} color={textColor} /> : null}
    </Row>
  );

  return (
    <Pressable
      disabled={inactive}
      onPress={() => { if (inactive) return; haptic.tap(); onPress?.(); }}
      accessibilityRole="button"
      accessibilityState={{ disabled: inactive, busy: loading }}
      style={({ pressed, hovered, focused }: any) => [
        {
          minHeight: TOUCH_TARGET,
          borderRadius: R.md,
          paddingVertical: pad,
          paddingHorizontal: size === 'sm' ? 12 : 18,
          transform: [{ scale: pressed && !inactive ? 0.98 : 1 }],
          borderWidth: solid ? 0 : CARD_BORDER,
          borderColor,
          backgroundColor: bg,
          overflow: 'hidden',
          alignSelf: full ? 'stretch' : 'flex-start',
        },
        inactive && { opacity: 0.45 },
        !inactive && pressed && { opacity: 0.9 },
        !inactive && hovered && (isBrand ? { backgroundColor: primary } : solid ? undefined : { backgroundColor: alpha(C.hover, 0.12) }),
        !inactive && focused && { borderColor: primary },
        style,
      ]}
    >
      {loading ? (
        <View pointerEvents="none" style={st.btnSpinner}>
          <ActivityIndicator color={textColor} />
        </View>
      ) : null}
      {inner}
    </Pressable>
  );
}

export function IconBtn({
  name, onPress, color = C.mut, size = TOUCH_TARGET, badge, disabled, variant = 'default',
}: {
  name: keyof typeof Ionicons.glyphMap; onPress?: () => void; color?: string;
  size?: number; badge?: boolean; disabled?: boolean; variant?: 'default' | 'primary' | 'ghost';
}) {
  const { primary } = useBrandTheme();
  // Tamanho visual e area de toque sao independentes: o icone mantem `size`,
  // enquanto a Pressable ocupa no minimo TOUCH_TARGET. Sem hitSlop, botoes
  // vizinhos nao sobrepoem suas areas tocaveis.
  const hit = Math.max(size, TOUCH_TARGET);
  const visual = Math.min(size, hit);
  const bg = variant === 'ghost' ? 'transparent' : variant === 'primary' ? primary : C.input;
  const borderColor = variant === 'ghost' ? 'transparent' : badge ? alpha(primary, 0.4) : C.border;
  const iconColor = variant === 'primary' ? C.tx : badge ? primary : color;

  return (
    <Pressable
      hitSlop={0}
      disabled={disabled}
      onPress={() => { if (disabled) return; haptic.tap(); onPress?.(); }}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      style={({ pressed, hovered, focused }: any) => [{
        width: hit,
        height: hit,
        minWidth: hit,
        minHeight: hit,
        borderRadius: R.md,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: bg,
        borderWidth: variant === 'ghost' ? 0 : CARD_BORDER,
        borderColor,
        opacity: disabled ? 0.45 : pressed ? 0.8 : 1,
      }, !disabled && hovered && { backgroundColor: alpha(C.hover, 0.12) }, !disabled && focused && { borderColor: primary }]}
    >
      <Ionicons name={name} size={visual * 0.46} color={iconColor} />
    </Pressable>
  );
}

export function Chip({ label, color = C.mut, icon, filled }: { label: string; color?: string; icon?: keyof typeof Ionicons.glyphMap; filled?: boolean }) {
  return (
    <Row gap={5} style={{
      paddingVertical: 4, paddingHorizontal: 10, borderRadius: R.pill,
      borderWidth: CARD_BORDER, borderColor: alpha(color, 0.34), backgroundColor: filled ? alpha(color, 0.14) : alpha(color, 0.07),
    }}>
      {icon && <Ionicons name={icon} size={11} color={color} />}
      <Text style={{ fontFamily: F.bodyS, fontSize: 11.5, color }}>{label}</Text>
    </Row>
  );
}

type BadgeTone = 'neutral' | 'brand' | 'success' | 'warning' | 'danger' | 'info';
const BADGE_TONE: Record<BadgeTone, string> = {
  neutral: C.mut, brand: C.brand, success: C.success,
  warning: C.warning, danger: C.danger, info: C.info,
};

export function Badge({ label, tone = 'neutral', style }: { label: React.ReactNode; tone?: BadgeTone; style?: StyleProp<ViewStyle> }) {
  const { primary } = useBrandTheme();
  const color = tone === 'brand' ? primary : BADGE_TONE[tone];
  return (
    <View style={[st.badge, { borderColor: alpha(color, 0.36), backgroundColor: alpha(color, 0.14) }, style]}>
      <Text style={[T.tiny, { color, fontFamily: F.bodyB }]}>{label}</Text>
    </View>
  );
}

export function Divider({ vertical = false, style }: { vertical?: boolean; style?: StyleProp<ViewStyle> }) {
  return <View style={[vertical ? st.dividerVertical : st.divider, style]} />;
}

type StateKind = 'empty' | 'loading' | 'error' | 'success' | 'offline';
const STATE_ICON: Record<StateKind, keyof typeof Ionicons.glyphMap> = {
  empty: 'cube-outline', loading: 'refresh-outline', error: 'alert-circle-outline',
  success: 'checkmark-circle-outline', offline: 'wifi-outline',
};
const STATE_COLOR: Record<StateKind, string> = {
  empty: C.mut, loading: C.brand, error: C.danger, success: C.success, offline: C.warning,
};

/** Estados documentados em Sistema/Padroes e estados.png. */
export function StateBlock({ kind = 'empty', icon, title, body, action }: {
  kind?: StateKind; icon?: keyof typeof Ionicons.glyphMap; title: string;
  body?: string; action?: React.ReactNode;
}) {
  const color = STATE_COLOR[kind];
  return (
    <View style={st.stateBlock}>
      <View style={[st.stateIcon, { backgroundColor: alpha(color, 0.12), borderColor: alpha(color, 0.32) }]}>
        <Ionicons name={icon ?? STATE_ICON[kind]} size={24} color={color} />
      </View>
      <Text style={[T.h3, { textAlign: 'center' }]}>{title}</Text>
      {!!body && <Text style={[T.small, { textAlign: 'center', maxWidth: 320 }]}>{body}</Text>}
      {action}
    </View>
  );
}

export function ErrorState({ title = 'Não foi possível salvar.', body, action }: { title?: string; body?: string; action?: React.ReactNode }) {
  return <StateBlock kind="error" title={title} body={body} action={action} />;
}

export function SuccessState({ title = 'Tudo certo.', body, action }: { title?: string; body?: string; action?: React.ReactNode }) {
  return <StateBlock kind="success" title={title} body={body} action={action} />;
}

export function OfflineState({ body = 'Confira sua conexão e tente novamente.', action }: { body?: string; action?: React.ReactNode }) {
  return <StateBlock kind="offline" title="Sem conexão" body={body} action={action} />;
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

export function Field({ label, children, error, hint }: { label: string; children: React.ReactNode; error?: string; hint?: string }) {
  return (
    <View style={{ gap: 6, flex: 1 }}>
      <Text style={T.label}>{label}</Text>
      {children}
      {!!error && <Text accessibilityRole="alert" style={[T.tiny, { color: C.danger }]}>{error}</Text>}
      {!error && !!hint && <Text style={T.tiny}>{hint}</Text>}
    </View>
  );
}

export function Input(props: React.ComponentProps<typeof TextInput> & { error?: string; helper?: string }) {
  const { error, helper, ...rest } = props;
  const [focus, setFocus] = React.useState(false);
  return (
    <View style={{ gap: 5 }}>
      <TextInput
        placeholderTextColor={C.muted}
        {...rest}
        onFocus={(e) => { setFocus(true); rest.onFocus?.(e); }}
        onBlur={(e) => { setFocus(false); rest.onBlur?.(e); }}
        style={[st.input, focus && { borderColor: C.brand }, !!error && { borderColor: C.danger }, rest.style]}
      />
      {!!error && <Text accessibilityRole="alert" style={[T.tiny, { color: C.danger }]}>{error}</Text>}
      {!error && !!helper && <Text style={T.tiny}>{helper}</Text>}
    </View>
  );
}

export function Select<T extends string>({ value, options, onChange, placeholder, error }: { value: T | ''; options: { value: T; label: string }[]; onChange: (v: T) => void; placeholder?: string; error?: string }) {
  const [open, setOpen] = React.useState(false);
  const current = options.find((o) => o.value === value);
  return (
    <View style={{ gap: 5, position: 'relative', zIndex: open ? 20 : 0 }}>
      <Pressable
        onPress={() => setOpen((v) => !v)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        style={[st.input, { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, open && { borderColor: C.brand }, !!error && { borderColor: C.danger }]}
      >
        <Text style={{ color: current ? C.tx : C.muted, fontFamily: F.body, fontSize: 14, flex: 1 }} numberOfLines={1}>
          {current?.label ?? placeholder ?? 'Selecionar'}
        </Text>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={15} color={C.mut} />
      </Pressable>
      {!!error && <Text accessibilityRole="alert" style={[T.tiny, { color: C.danger }]}>{error}</Text>}
      {open && (
        <View style={[st.selectList, { position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 20 }]}>
          <ScrollView style={{ maxHeight: 220 }} nestedScrollEnabled>
            {options.map((o) => (
              <Pressable
                key={o.value}
                onPress={() => { onChange(o.value); setOpen(false); haptic.phase(); }}
                style={({ pressed }) => [st.selectRow, pressed && { backgroundColor: C.s3 }, o.value === value && { backgroundColor: alpha(C.brand, 0.1) }]}
              >
                <Text style={{ fontFamily: o.value === value ? F.bodyS : F.body, fontSize: 13.5, color: o.value === value ? C.brand : C.tx }}>{o.label}</Text>
                {o.value === value && <Ionicons name="checkmark" size={15} color={C.brand} />}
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

export function Toggle({ value, onChange, label, icon, disabled }: { value: boolean; onChange: (v: boolean) => void; label: string; icon?: keyof typeof Ionicons.glyphMap; disabled?: boolean }) {
  return (
    <Row gap={12} style={[st.toggleRow, disabled && { opacity: 0.45 }]}>
      {icon && <Ionicons name={icon} size={18} color={C.mut} />}
      <Text style={{ fontFamily: F.bodyM, fontSize: 14, color: C.tx, flex: 1 }}>{label}</Text>
      {Platform.OS === 'web' ? (
        <Pressable
          disabled={disabled}
          onPress={() => onChange(!value)}
          accessibilityRole="switch"
          accessibilityState={{ checked: value, disabled }}
          style={[st.webSwitch, value && { backgroundColor: alpha(C.brand, 0.25), borderColor: C.brand }]}
        >
          <View style={[st.webKnob, value && { left: 21, backgroundColor: C.brand }]} />
        </Pressable>
      ) : (
        <RNSwitch
          value={value}
          onValueChange={disabled ? undefined : onChange}
          disabled={disabled}
          trackColor={{ false: C.subtle, true: alpha(C.brand, 0.4) }}
          thumbColor={value ? C.brand : C.muted}
          ios_backgroundColor={C.subtle}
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

/** Cartão de métrica compacto dos dashboards (Figma: 3 colunas em 390/428 px). */
export function MetricCard({
  label, value, icon, color = C.brand, hint, style,
}: {
  label: string; value: string | number; icon?: keyof typeof Ionicons.glyphMap;
  color?: string; hint?: string; style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[st.card, { flex: 1, minWidth: 0, padding: 12, borderRadius: R.md }, style]}>
      <Row gap={6}>
        {icon ? <Ionicons name={icon} size={13} color={color} /> : null}
        <Text
          style={[T.label, { flexShrink: 1, color: C.mut, fontSize: 10, letterSpacing: 0.3, textTransform: 'none' }]}
          numberOfLines={2}
        >
          {label}
        </Text>
      </Row>
      <Text
        style={{ fontFamily: F.dispX, fontSize: 23, lineHeight: 27, color: C.tx, marginTop: 8 }}
        numberOfLines={1}
      >
        {value}
      </Text>
      {!!hint && <Text style={[T.tiny, { marginTop: 4 }]} numberOfLines={2}>{hint}</Text>}
    </View>
  );
}

export function Empty({ icon = 'barbell-outline', title, body, action }: { icon?: keyof typeof Ionicons.glyphMap; title: string; body?: string; action?: React.ReactNode }) {
  return (
    <View style={st.stateBlock}>
      <View style={[st.stateIcon, { backgroundColor: C.input, borderColor: C.border }]}>
        <Ionicons name={icon} size={24} color={C.muted} />
      </View>
      <Text style={[T.h3, { textAlign: 'center' }]}>{title}</Text>
      {!!body && <Text style={[T.small, { textAlign: 'center', maxWidth: 320 }]}>{body}</Text>}
      {action}
    </View>
  );
}

export function Loader({ label }: { label?: string }) {
  return (
    <View style={st.stateBlock}>
      <ActivityIndicator color={C.brand} size="large" />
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

export function Screen({ children, pad = true, padTop = S.lg, floatingTabs = false }: {
  children: React.ReactNode; pad?: boolean; padTop?: number; floatingTabs?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const isDesktop = useIsDesktop();
  // Padding lateral padrao de tela: 16px no mobile e 32px no desktop.
  const gutter = isDesktop ? 32 : GRID;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: C.background }}
      contentContainerStyle={[
        {
          paddingHorizontal: pad ? gutter : 0,
          paddingTop: pad ? (isDesktop ? Math.max(padTop, 24) : padTop) : 0,
          // Respeita o home indicator sem empurrar o conteudo para baixo do header global.
          paddingBottom: Math.max(48, insets.bottom + 24),
          maxWidth: isDesktop ? 1400 : 1100,
          width: '100%',
          alignSelf: 'center',
        },
        floatingTabs && st.floatingTabBottom,
      ]}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
    >
      {children}
    </ScrollView>
  );
}

export const st = StyleSheet.create({
  floatingTabBottom: { paddingBottom: 90 },
  card: {
    backgroundColor: C.card, borderWidth: CARD_BORDER, borderColor: C.border,
    borderRadius: R.lg, padding: S.lg, ...shadow,
  },
  input: {
    backgroundColor: C.input, borderWidth: CARD_BORDER, borderColor: C.border,
    borderRadius: R.md, minHeight: TOUCH_TARGET, paddingVertical: 11, paddingHorizontal: 13,
    color: C.text, fontFamily: F.body,
    // WebKit do iOS amplia a pagina ao focar input com fonte < 16px e o zoom
    // fica preso apos o login. No web usa 16px; nativo mantem 14px.
    fontSize: Platform.select({ web: 16, default: 14 }),
  },
  selectList: { marginTop: 6, backgroundColor: C.input, borderWidth: CARD_BORDER, borderColor: C.border, borderRadius: R.md, overflow: 'hidden', ...shadow },
  selectRow: { paddingVertical: 11, paddingHorizontal: 13, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: CARD_BORDER, borderBottomColor: C.border },
  stepBtn: { width: TOUCH_TARGET, height: TOUCH_TARGET, borderRadius: R.md, backgroundColor: C.input, borderWidth: CARD_BORDER, borderColor: C.border, alignItems: 'center', justifyContent: 'center' },
  toggleRow: { backgroundColor: C.input, borderWidth: CARD_BORDER, borderColor: C.border, borderRadius: R.md, minHeight: TOUCH_TARGET, paddingVertical: 12, paddingHorizontal: 14 },
  webSwitch: { width: TOUCH_TARGET, height: 25, borderRadius: R.pill, backgroundColor: C.subtle, borderWidth: CARD_BORDER, borderColor: C.border },
  webKnob: { position: 'absolute', top: 2, left: 2, width: 19, height: 19, borderRadius: R.pill, backgroundColor: C.muted },
  btnSpinner: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  badge: { paddingVertical: 3, paddingHorizontal: 8, borderRadius: R.pill, borderWidth: CARD_BORDER },
  divider: { height: CARD_BORDER, backgroundColor: C.border, width: '100%' },
  dividerVertical: { width: CARD_BORDER, backgroundColor: C.border, alignSelf: 'stretch' },
  stateBlock: { alignItems: 'center', paddingVertical: 40, paddingHorizontal: GRID * 2, gap: 10 },
  stateIcon: { width: 54, height: 54, borderRadius: R.lg, borderWidth: CARD_BORDER, alignItems: 'center', justifyContent: 'center' },
});
