import { Platform, TextStyle } from 'react-native';

/** VSFiT Personal — tokens do Design System exportado do Figma (Sistema/Fundamentos).
 *  Os nomes antigos (bg, s1, s2, orange, ...) sao preservados por compatibilidade. */
export const C = {
  // Superficies
  bg: '#0A0B0E',
  s1: '#141519',
  s2: '#1C1D22',
  s3: '#24252B',
  line: '#2A2B30',
  line2: '#3A3C44',
  tx: '#FFFFFF',
  mut: '#9CA3AF',
  dim: '#6B7280',

  // Marca, acentos e estados (nomes historicos)
  orange: '#E8112D',
  hot: '#FF3B4E',
  amber: '#F59E0B',
  volt: '#D9DCE5',
  green: '#22C55E',
  cyan: '#06B6D4',
  blue: '#3B82F6',
  magenta: '#EC4899',
  violet: '#8B5CF6',
  yellow: '#EAB308',
  red: '#EF4444',
  scrim: 'rgba(5,6,15,0.72)',

  // Aliases semanticos do Figma (para uso nas proximas sprints)
  background: '#0A0B0E',
  card: '#141519',
  input: '#1C1D22',
  border: '#2A2B30',
  primary: '#E8112D',
  hover: '#FF3B4E',
  success: '#22C55E',
  warning: '#F59E0B',
  error: '#EF4444',
  info: '#60A5FA',
  warm: '#FB923C',
  text: '#FFFFFF',
  textSecondary: '#9CA3AF',
  textMuted: '#6B7280',
} as const;

export const TECH_COLOR: Record<string, string> = {
  normal: C.orange,
  drop: C.orange,
  rp: C.cyan,
  bi: C.magenta,
  iso: C.violet,
  amrap: C.hot,
  rest: C.blue,
};

/** Fases de cadencia: laranja / amarelo / verde / cinza / violeta (Sistema/Marca e midia). */
export const PHASE_COLOR: Record<string, string> = {
  E: C.warm,
  P: C.warning,
  C: C.success,
  R: C.dim,
  H: C.violet,
};

export const S = { xs: 8, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, hero: 32, xxxl: 40 };
export const R = { sm: 8, md: 12, lg: 16, xl: 24, pill: 999 };

export const F = {
  disp: 'Sora_700Bold',
  dispX: 'Sora_800ExtraBold',
  dispS: 'Sora_600SemiBold',
  body: 'Inter_400Regular',
  bodyM: 'Inter_500Medium',
  bodyS: 'Inter_600SemiBold',
  bodyB: 'Inter_700Bold',
  mono: 'JetBrainsMono_500Medium',
  monoB: 'JetBrainsMono_700Bold',
};

const base: TextStyle = { color: C.tx, fontFamily: F.body };

export const T = {
  hero: { ...base, fontFamily: F.dispX, fontSize: 32, lineHeight: 38, letterSpacing: -0.6 },
  h1: { ...base, fontFamily: F.dispX, fontSize: 26, lineHeight: 31, letterSpacing: -0.4 },
  h2: { ...base, fontFamily: F.disp, fontSize: 18, lineHeight: 23, letterSpacing: -0.2 },
  h3: { ...base, fontFamily: F.disp, fontSize: 15, lineHeight: 20 },
  body: { ...base, fontSize: 14, lineHeight: 21 },
  small: { ...base, fontSize: 12.5, lineHeight: 18, color: C.mut },
  tiny: { ...base, fontSize: 11, lineHeight: 15, color: C.dim },
  kicker: { ...base, fontFamily: F.monoB, fontSize: 11, letterSpacing: 1.6, color: C.orange, textTransform: 'uppercase' as const },
  label: { ...base, fontFamily: F.monoB, fontSize: 10.5, letterSpacing: 1.2, color: C.dim, textTransform: 'uppercase' as const },
  mono: { ...base, fontFamily: F.mono, fontSize: 12 },
  monoB: { ...base, fontFamily: F.monoB, fontSize: 13 },
  num: { ...base, fontFamily: F.dispX, fontSize: 40, lineHeight: 44, letterSpacing: -1 },
  timer: { ...base, fontFamily: F.monoB, fontSize: 46, lineHeight: 50, letterSpacing: -1 },
  cta: { ...base, fontFamily: F.dispX, fontSize: 15, letterSpacing: 0.4, textTransform: 'uppercase' as const },
};

export const shadow = Platform.select({
  web: { boxShadow: '0 18px 50px -18px rgba(0,0,0,0.7)' } as any,
  default: {
    shadowColor: '#000',
    shadowOpacity: 0.45,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 14 },
    elevation: 12,
  },
});

export const glow = (color: string, radius = 18) =>
  Platform.select({
    web: { boxShadow: `0 8px 28px -8px ${color}` } as any,
    default: {
      shadowColor: color,
      shadowOpacity: 0.55,
      shadowRadius: radius,
      shadowOffset: { width: 0, height: 6 },
      elevation: 8,
    },
  });

export const AVATAR_HUES = [C.volt, C.orange, C.blue, C.magenta, C.violet, C.cyan, C.hot, C.green];

export function avatarHue(id: string) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return AVATAR_HUES[h % AVATAR_HUES.length];
}

export function initials(name: string) {
  return name.trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
}

export function alpha(hex: string, a: number) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}