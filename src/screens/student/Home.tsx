import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import type { ImageSourcePropType, ImageStyle, StyleProp, ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, F, S, alpha } from '../../theme';
import { useBrandTheme } from '../../hooks/useBrandTheme';
import { useApp, workoutForToday, streakOf, workoutsOf, last7 } from '../../state/appStore';
import { dKey, estMinutes, fmtDate, fmtVol, mmss, todayKey, weekday } from '../../domain/library';
import { sortWorkoutsByDay } from '../../domain/programs';
import { WORKOUT_DAYS, Workout } from '../../domain/types';
import { VIDEO_MAP } from '../../data/videoMap';
import { Avatar, Screen } from '../../components/ui';
import { LinearGradient } from '../../components/LinearGradient';
import { openModal } from '../../state/uiStore';
import { buildStudentPublicationNotifications } from '../../domain/studentNotifications';
import BrandIdentity from '../../components/BrandIdentity';

function fmtTon(kg: number) {
  return `${(kg / 1000).toLocaleString('pt-BR', {
    minimumFractionDigits: 1, maximumFractionDigits: 1,
  })} t`;
}

function nextWorkout(workouts: Workout[], studentId: string) {
  const today = (new Date().getDay() + 6) % 7;
  for (let i = 1; i <= 7; i++) {
    const value = WORKOUT_DAYS[(today + i) % WORKOUT_DAYS.length].value;
    const workout = workouts.find((w) => w.studentId === studentId && w.dayOfWeek === value);
    if (workout) return { workout, day: WORKOUT_DAYS[(today + i) % WORKOUT_DAYS.length], inDays: i };
  }
  return null;
}

/** Foco/categoria do treino -> imagem local do grupo muscular (case insensitive). */
function getMuscleImage(...values: Array<string | null | undefined>): ImageSourcePropType {
  const text = values.filter(Boolean).join(' ').toLocaleLowerCase('pt-BR');

  if (/(peito|tr[íi]ceps|supino)/.test(text)) return require('../../../assets/peito.jpg');
  if (/(pernas|inferiores|quadr[íi]ceps|posterior|gl[úu]teo|agachamento)/.test(text)) return require('../../../assets/pernas.jpg');
  if (/(costas|dorsal|b[íi]ceps|remada|puxada)/.test(text)) return require('../../../assets/costas.jpg');
  if (/(ombros|deltoide|eleva[çc][ãa]o)/.test(text)) return require('../../../assets/ombros.jpg');
  if (/(abd[ôo]men|core|abdominal)/.test(text)) return require('../../../assets/abdomen.jpg');

  return require('../../../assets/peito.jpg');
}

const WORKOUT_CARD_IMAGES: ImageSourcePropType[] = [
  require('../../../assets/peito.jpg'),
  require('../../../assets/pernas.jpg'),
  require('../../../assets/costas.jpg'),
  require('../../../assets/ombros.jpg'),
  require('../../../assets/abdomen.jpg'),
];

function getUniqueWorkoutImages(workouts: Workout[]): ImageSourcePropType[] {
  const used = new Set<ImageSourcePropType>();
  return workouts.map((workout, index) => {
    const preferred = getMuscleImage(workout.focus, workout.title);
    const image = used.has(preferred)
      ? WORKOUT_CARD_IMAGES.find((source) => !used.has(source)) ?? WORKOUT_CARD_IMAGES[index % WORKOUT_CARD_IMAGES.length]
      : preferred;
    used.add(image);
    return image;
  });
}

/** Imagem local por grupo muscular, com fallback visual se o asset falhar. */
function MuscleImage({ focus, title, imageSource, style, iconSize = 20 }: {
  focus?: string | null;
  title?: string | null;
  imageSource?: ImageSourcePropType;
  style: StyleProp<ImageStyle>;
  iconSize?: number;
}) {
  const [failed, setFailed] = React.useState(false);
  const source = imageSource ?? getMuscleImage(focus, title);

  React.useEffect(() => setFailed(false), [source]);

  if (failed) {
    return (
      <View style={[style as StyleProp<ViewStyle>, s.imageFallback]}>
        <LinearGradient
          colors={['#24252B', '#141519']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
        <Ionicons name="barbell-outline" size={iconSize} color="#6B7280" />
      </View>
    );
  }

  return (
    <Image
      source={source}
      style={style}
      resizeMode="cover"
      onError={() => setFailed(true)}
    />
  );
}

export default function StudentHome() {
  const nav = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const { primary, secondary } = useBrandTheme();
  const {
    students, workouts, programs, sessions, messages, coach, coachAvatarUri, activeStudentId,
    notificationSeenAt, readSessionAlertIds, dismissedNotificationIds,
  } = useApp();
  const syncStudentUpdates = useApp((state) => state.syncStudentUpdates);
  const syncThread = useApp((state) => state.syncThread);
  const st = students.find((item) => item.id === activeStudentId) ?? students[0];
  const studentId = st?.id ?? null;

  useFocusEffect(React.useCallback(() => {
    if (!studentId) return undefined;
    const refresh = () => {
      void syncStudentUpdates();
      void syncThread(studentId).catch((error) => {
        console.warn('Não foi possível atualizar as mensagens do aluno:', error);
      });
    };
    refresh();
    const timer = setInterval(refresh, 30000);
    return () => clearInterval(timer);
  }, [studentId, syncStudentUpdates, syncThread]));

  if (!st) {
    return (
      <Screen pad={false} padTop={0}>
        <View style={[s.root, { paddingTop: insets.top + S.sm, backgroundColor: secondary }]}>
          <View style={s.emptyCard}>
            <Text style={s.emptyText}>Peça ao seu personal um convite para começar.</Text>
          </View>
        </View>
      </Screen>
    );
  }

  const firstName = st.name.trim().split('@')[0].split(/\s+/)[0] || 'Aluno';
  const initials = st.name.trim().split(/\s+/).slice(0, 2).map((part) => part[0] ?? '').join('').toUpperCase() || 'AL';
  const mine = sessions.filter((item) => item.studentId === st.id);
  const unreadFromCoach = messages.filter((item) =>
    item.studentId === st.id && item.senderRole === 'coach' && !item.readAt).length;
  const publicationNotifications = buildStudentPublicationNotifications(
    st, workouts, programs, notificationSeenAt, readSessionAlertIds, dismissedNotificationIds,
  );
  const notificationCount = unreadFromCoach + publicationNotifications.filter((item) => item.unread).length;
  const assigned = sortWorkoutsByDay(workoutsOf(st.id));
  const visibleAssigned = assigned.slice(0, 3);
  const assignedImages = getUniqueWorkoutImages(visibleAssigned);
  const w = workoutForToday(st.id, workouts);
  const doneToday = mine.some((item) => item.date === todayKey());
  const streak = streakOf(st.id, sessions);
  const doneSet = new Set(mine.map((item) => item.date));
  const next = nextWorkout(workouts, st.id);

  const week = last7(mine);
  const weekSessions = week.reduce((acc, day) => acc + day.n, 0);
  const totalVolume = mine.reduce((acc, session) => acc + session.volume, 0);

  const recoveryText = next
    ? `Seu próximo treino é ${next.inDays === 1 ? 'amanhã' : next.day.label.toLowerCase()} · ${next.workout.title}.`
    : 'Seu personal ainda não agendou o próximo treino.';

  const streakColor = streak === 0 ? '#6B7280' : doneToday ? '#22C55E' : '#EAB308';
  const todayIndex = (new Date().getDay() + 6) % 7;

  return (
    <Screen pad={false} padTop={0}>
      <View style={[s.root, { paddingTop: insets.top + S.sm, backgroundColor: secondary }]}>
        <View style={s.header}>
          <View style={s.headerTop}>
            <BrandIdentity size={46} textSize={18} />
            <View style={s.headerActions}>
              <Pressable
                onPress={() => openModal({ type: 'notifications' })}
                accessibilityRole="button"
                accessibilityLabel={notificationCount ? `Notificações, ${notificationCount} novas` : 'Notificações'}
                style={({ pressed }) => [s.notificationButton, pressed && s.pressed]}
              >
                <Ionicons name="notifications-outline" size={23} color="#E5E7EB" />
                {notificationCount > 0 && (
                  <View style={[s.notificationBadge, { backgroundColor: primary }]}>
                    <Text style={s.notificationBadgeLabel}>{notificationCount > 99 ? '99+' : notificationCount}</Text>
                  </View>
                )}
              </Pressable>
              <Pressable
                onPress={() => nav.navigate('Profile')}
                accessibilityRole="button"
                accessibilityLabel="Abrir meu perfil"
                style={({ pressed }) => [s.avatar, pressed && s.pressed]}
              >
                {st.avatarUrl ? (
                  <Image
                    key={st.avatarUrl}
                    source={{ uri: st.avatarUrl }}
                    style={s.avatarImage}
                    resizeMode="cover"
                  />
                ) : (
                  <Text style={s.avatarText}>{initials}</Text>
                )}
              </Pressable>
            </View>
          </View>
          <View style={s.headerCopy}>
            <Text style={s.greeting}>Olá, {firstName}</Text>
            <Text style={s.greetingSub}>Mais forte a cada treino.</Text>
          </View>
        </View>

        <View style={[s.streakPill, { borderColor: alpha(streakColor, 0.32), backgroundColor: alpha(streakColor, 0.12) }]}>
          <Ionicons name="flame" size={14} color={streakColor} />
          <Text style={[s.streakText, { color: streakColor }]}>
            {streak} dia{streak === 1 ? '' : 's'} de sequência
          </Text>
        </View>

        {w ? (
          <View style={s.heroCard}>
            <MuscleImage focus={w.focus} title={w.title} style={StyleSheet.absoluteFill} iconSize={44} />
            <LinearGradient
              colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.8)']}
              start={{ x: 0, y: 0 }}
              end={{ x: 0, y: 1 }}
              style={s.heroOverlay}
            />
            <View style={s.heroContent}>
              <Text style={[s.heroKicker, { color: primary }]}>{doneToday ? 'Treino de hoje concluído' : 'Treino de hoje'}</Text>
              <Text style={s.heroTitle} numberOfLines={2}>{w.title}</Text>
              <Text style={s.heroMeta}>
                {w.items.length} exercícios • ~{estMinutes(w.items)} min
              </Text>
              <Pressable
                onPress={() => nav.navigate('WorkoutDetail', { workoutId: w.id })}
                accessibilityRole="button"
                accessibilityLabel={doneToday ? 'Treinar novamente' : 'Começar treino'}
                style={({ pressed }) => [s.heroButton, { backgroundColor: primary }, pressed && s.pressed]}
              >
                <Text style={s.heroButtonLabel}>{doneToday ? 'Treinar novamente' : 'Começar treino'}</Text>
              </Pressable>
            </View>
          </View>
        ) : (
          <View style={s.restCard}>
            <Ionicons name="moon" size={48} color={primary} style={s.restIcon} />
            <Text style={s.restTitle}>Descanse hoje</Text>
            <Text style={s.restSubtitle}>Recuperar também é evoluir.</Text>
            <Text style={s.restInfo}>{recoveryText}</Text>
            <Pressable
              onPress={() => nav.navigate('Plans')}
              accessibilityRole="button"
              accessibilityLabel="Ver próximo treino"
              style={({ pressed }) => [s.restButton, pressed && s.pressed]}
            >
              <Text style={s.restButtonLabel}>Ver próximo treino</Text>
            </Pressable>
          </View>
        )}

        <View style={s.metrics}>
          <View style={s.metricCard}>
            <Text style={s.metricValue}>{String(weekSessions).padStart(2, '0')}</Text>
            <Text style={s.metricLabel}>Esta semana</Text>
          </View>
          <View style={s.metricCard}>
            <Text style={s.metricValue}>{String(streak).padStart(2, '0')}</Text>
            <Text style={s.metricLabel}>Dias seguidos</Text>
          </View>
          <View style={s.metricCard}>
            <Text style={s.metricValue}>{fmtTon(totalVolume)}</Text>
            <Text style={s.metricLabel}>Volume total</Text>
          </View>
        </View>

        <View style={s.weekRow}>
          {Array.from({ length: 7 }).map((_, index) => {
            const date = new Date();
            date.setHours(12, 0, 0, 0);
            date.setDate(date.getDate() - todayIndex + index);
            const key = dKey(date);
            const done = doneSet.has(key);
            const today = index === todayIndex;
            return (
              <View key={key} style={[s.weekDay, today && s.weekDayToday]}>
                <Text style={[s.weekLabel, today && s.weekLabelToday]}>{weekday(date)}</Text>
                <View style={[s.weekDot, done && s.weekDotDone]} />
              </View>
            );
          })}
        </View>

        <View style={s.sectionHead}>
          <Text style={s.sectionTitle}>Meus treinos</Text>
          <Pressable onPress={() => nav.navigate('Plans')} accessibilityRole="button">
            <Text style={s.sectionLink}>Ver todos</Text>
          </Pressable>
        </View>

        {visibleAssigned.length ? visibleAssigned.map((item, index) => {
          const videosOk = item.items.length > 0 && item.items.every((ex) => VIDEO_MAP[ex.exId] || ex.video);
          return (
            <Pressable
              key={item.id}
              onPress={() => nav.navigate('WorkoutDetail', { workoutId: item.id })}
              accessibilityRole="button"
              accessibilityLabel={`Abrir ${item.title}`}
              style={({ pressed }) => [s.workoutCard, pressed && s.pressed]}
            >
              <MuscleImage
                focus={item.focus}
                title={item.title}
                imageSource={assignedImages[index]}
                style={s.workoutThumb}
              />
              <View style={s.workoutInfo}>
                <Text style={s.workoutName} numberOfLines={1}>{item.title}</Text>
                <Text style={s.workoutMeta} numberOfLines={1}>
                  {item.items.length} exercícios • ~{estMinutes(item.items)} min
                </Text>
                <View style={s.workoutBadges}>
                  {!!item.focus && (
                    <View style={s.focusPill}>
                      <Text style={s.focusLabel}>{item.focus}</Text>
                    </View>
                  )}
                  {videosOk && <Text style={s.videoOk}>Vídeos ok</Text>}
                </View>
              </View>
              <Ionicons name="chevron-forward" size={18} color="#6B7280" />
            </Pressable>
          );
        }) : (
          <View style={s.emptyCard}>
            <Text style={s.emptyText}>Seu personal vai publicar seus treinos aqui.</Text>
          </View>
        )}

        <View style={s.sectionHead}>
          <Text style={s.sectionTitle}>Últimas sessões</Text>
          <Pressable onPress={() => nav.navigate('History')} accessibilityRole="button">
            <Text style={s.sectionLink}>Ver histórico</Text>
          </Pressable>
        </View>
        <View style={s.listCard}>
          {mine.length ? mine.slice(0, 3).map((session) => (
            <View key={session.id} style={s.sessionRow}>
              <Text style={s.sessionDate}>{fmtDate(session.ts).split(', ')[1]}</Text>
              <View style={s.sessionInfo}>
                <Text style={s.sessionTitle} numberOfLines={1}>{session.title}</Text>
                <Text style={s.sessionMeta}>{mmss(session.duration)} · {fmtVol(session.volume)} kg de volume</Text>
              </View>
              <Text style={[s.sessionStatus, session.partial && s.sessionStatusPartial]}>
                {session.partial ? 'Parcial' : 'Completo'}
              </Text>
            </View>
          )) : (
            <Text style={s.emptyText}>Sua primeira sessão aparece aqui.</Text>
          )}
        </View>

        <View style={s.sectionHead}>
          <Text style={s.sectionTitle}>Meu personal</Text>
        </View>
        <View style={s.coachCard}>
          <View style={s.coachRow}>
            {coach.brandLogoUrl || coach.avatarUrl || coachAvatarUri ? (
              <Image
                key={coach.brandLogoUrl ?? coach.avatarUrl ?? coachAvatarUri ?? ''}
                source={{ uri: coach.brandLogoUrl ?? coach.avatarUrl ?? coachAvatarUri ?? '' }}
                style={s.coachAvatarImage}
              />
            ) : (
              <Avatar name={coach.brandName || coach.name} id="coach" size={46} />
            )}
            <View style={s.coachInfo}>
              <Text style={s.coachName}>{coach.brandName || coach.name}</Text>
              <Text style={s.coachMeta}>{coach.cref} · responde em ~2h</Text>
            </View>
            {!!unreadFromCoach && (
              <View style={[s.unreadBadge, { backgroundColor: primary }]}>
                <Text style={s.unreadBadgeLabel}>Nova msg</Text>
              </View>
            )}
          </View>
          <Text style={s.coachBody}>Dúvida sobre uma técnica ou carga? Manda direto — ele acompanha cada série sua.</Text>
          {!w && !!assigned.length && <Text style={s.coachBody}>{recoveryText}</Text>}
          <Pressable
            onPress={() => nav.navigate('Messages', { targetUserId: st.coachId })}
            accessibilityRole="button"
            style={({ pressed }) => [s.messageButton, pressed && s.pressed]}
          >
            <Ionicons name="chatbubble-outline" size={16} color="#FFFFFF" />
            <Text style={s.messageLabel}>Enviar mensagem</Text>
          </Pressable>
        </View>
      </View>
    </Screen>
  );
}

const s = StyleSheet.create({
  root: { paddingHorizontal: 16, paddingBottom: 90 },
  header: { gap: 12 },
  headerTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  headerCopy: { minWidth: 0 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  notificationButton: {
    width: 40, height: 40, alignItems: 'center', justifyContent: 'center',
  },
  notificationBadge: {
    position: 'absolute', top: -5, right: -5, minWidth: 17, height: 17, borderRadius: 9,
    backgroundColor: '#E8112D', borderWidth: 1.5, borderColor: '#0A0B0E',
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3,
  },
  notificationBadgeLabel: { color: '#FFFFFF', fontFamily: F.bodyB, fontSize: 9, lineHeight: 11 },
  greeting: { color: '#FFFFFF', fontFamily: F.dispX, fontSize: 28, lineHeight: 34, letterSpacing: -0.4 },
  greetingSub: { color: '#8E8E93', fontFamily: F.body, fontSize: 14, marginTop: 4 },
  avatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#2A2B30', alignItems: 'center', justifyContent: 'center' },
  avatarImage: { width: 40, height: 40, borderRadius: 20 },
  avatarText: { color: '#FFFFFF', fontFamily: F.bodyB, fontSize: 14 },
  streakPill: {
    alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6,
    marginTop: 8, paddingVertical: 6, paddingHorizontal: 10, borderRadius: 999, borderWidth: 1,
  },
  streakText: { fontFamily: F.bodyB, fontSize: 12 },
  heroCard: { height: 280, borderRadius: 20, overflow: 'hidden', marginTop: 24, backgroundColor: '#141519' },
  heroOverlay: { ...StyleSheet.absoluteFillObject },
  heroContent: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 20 },
  heroKicker: { color: '#E8112D', fontFamily: F.bodyB, fontSize: 12, letterSpacing: 1, textTransform: 'uppercase' },
  heroTitle: { color: '#FFFFFF', fontFamily: F.dispX, fontSize: 24, lineHeight: 30, marginTop: 8 },
  heroMeta: { color: 'rgba(255,255,255,0.7)', fontFamily: F.body, fontSize: 14, marginTop: 4 },
  heroButton: {
    height: 48, borderRadius: 12, backgroundColor: '#E8112D',
    alignItems: 'center', justifyContent: 'center', marginTop: 16,
  },
  heroButtonLabel: { color: '#FFFFFF', fontFamily: F.bodyB, fontSize: 15 },
  restCard: {
    height: 280, marginTop: 24, padding: 32, borderRadius: 20,
    backgroundColor: '#141519', borderWidth: 1, borderColor: '#2A2B30',
    justifyContent: 'center', alignItems: 'center',
  },
  restIcon: { marginBottom: 16 },
  restTitle: { color: '#FFFFFF', fontFamily: F.dispX, fontSize: 24, lineHeight: 30, textAlign: 'center' },
  restSubtitle: { color: '#8E8E93', fontFamily: F.body, fontSize: 14, textAlign: 'center', marginTop: 6 },
  restInfo: { color: '#D1D5DB', fontFamily: F.body, fontSize: 12, textAlign: 'center', marginTop: 8 },
  restButton: {
    width: '100%', height: 48, borderRadius: 12,
    backgroundColor: 'transparent', borderWidth: 1, borderColor: '#2A2B30',
    alignItems: 'center', justifyContent: 'center', marginTop: 24,
  },
  restButtonLabel: { color: '#FFFFFF', fontFamily: F.bodyB, fontSize: 14 },
  metrics: { flexDirection: 'row', gap: 12, marginTop: 24 },
  metricCard: {
    flex: 1, backgroundColor: '#141519', borderWidth: 1, borderColor: '#2A2B30',
    borderRadius: 12, padding: 12,
  },
  metricValue: { color: '#FFFFFF', fontFamily: F.dispX, fontSize: 20 },
  metricLabel: { color: '#8E8E93', fontFamily: F.body, fontSize: 12, marginTop: 4 },
  weekRow: { flexDirection: 'row', gap: 7, marginTop: 16 },
  weekDay: {
    flex: 1, maxWidth: 62, alignItems: 'center', paddingVertical: 10, borderRadius: 12,
    borderWidth: 1, borderColor: '#2A2B30', backgroundColor: '#141519',
  },
  weekDayToday: { borderColor: alpha(C.brand, 0.5) },
  weekLabel: { color: '#6B7280', fontFamily: F.bodyB, fontSize: 11.5 },
  weekLabelToday: { color: '#E8112D' },
  weekDot: { width: 8, height: 8, borderRadius: 4, marginTop: 8, backgroundColor: '#24252B' },
  weekDotDone: { backgroundColor: '#22C55E' },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 32, marginBottom: 12 },
  sectionTitle: { color: '#FFFFFF', fontFamily: F.disp, fontSize: 18, fontWeight: '700' },
  sectionLink: { color: '#E8112D', fontFamily: F.bodyS, fontSize: 14 },
  listCard: {
    backgroundColor: '#141519', borderWidth: 1, borderColor: '#2A2B30',
    borderRadius: 12, paddingHorizontal: 12,
  },
  workoutCard: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: '#141519', borderWidth: 1, borderColor: '#2A2B30',
    borderRadius: 12, padding: 12, marginBottom: 12,
  },
  workoutThumb: { width: 56, height: 56, borderRadius: 8, overflow: 'hidden' },
  imageFallback: { backgroundColor: '#1C1D22', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  workoutInfo: { flex: 1, minWidth: 0 },
  workoutName: { color: '#FFFFFF', fontFamily: F.bodyB, fontSize: 14 },
  workoutMeta: { color: '#8E8E93', fontFamily: F.body, fontSize: 12, marginTop: 3 },
  workoutBadges: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  focusPill: { borderRadius: 999, backgroundColor: 'rgba(34,197,94,0.14)', paddingHorizontal: 8, paddingVertical: 3 },
  focusLabel: { color: '#22C55E', fontFamily: F.bodyS, fontSize: 11.5 },
  videoOk: { color: '#22C55E', fontFamily: F.bodyS, fontSize: 11.5 },
  emptyCard: {
    backgroundColor: '#141519', borderWidth: 1, borderColor: '#2A2B30',
    borderRadius: 12, padding: 16,
  },
  emptyText: { color: '#8E8E93', fontFamily: F.body, fontSize: 13 },
  sessionRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#2A2B30' },
  sessionDate: { color: '#6B7280', fontFamily: F.mono, fontSize: 12, width: 52 },
  sessionInfo: { flex: 1, minWidth: 0 },
  sessionTitle: { color: '#FFFFFF', fontFamily: F.bodyB, fontSize: 14 },
  sessionMeta: { color: '#8E8E93', fontFamily: F.body, fontSize: 12, marginTop: 3 },
  sessionStatus: { color: '#22C55E', fontFamily: F.bodyS, fontSize: 12 },
  sessionStatusPartial: { color: '#8E8E93' },
  coachCard: {
    backgroundColor: '#141519', borderWidth: 1, borderColor: '#2A2B30',
    borderRadius: 12, padding: 16,
  },
  coachRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  coachAvatarImage: { width: 46, height: 46, borderRadius: 23, backgroundColor: '#2A2B30' },
  coachInfo: { flex: 1, minWidth: 0 },
  coachName: { color: '#FFFFFF', fontFamily: F.disp, fontSize: 15 },
  coachMeta: { color: '#8E8E93', fontFamily: F.body, fontSize: 12, marginTop: 3 },
  unreadBadge: {
    paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999,
    backgroundColor: '#E8112D',
  },
  unreadBadgeLabel: { color: '#FFFFFF', fontFamily: F.bodyS, fontSize: 11.5, fontWeight: '700' },
  coachBody: { color: '#8E8E93', fontFamily: F.body, fontSize: 13, marginTop: 14 },
  messageButton: {
    height: 44, borderRadius: 12, backgroundColor: '#1C1D22', borderWidth: 1,
    borderColor: '#2A2B30', flexDirection: 'row', alignItems: 'center',
    justifyContent: 'center', gap: 8, marginTop: 14,
  },
  messageLabel: { color: '#E0E0E0', fontFamily: F.bodyS, fontSize: 14 },
  pressed: { opacity: 0.82 },
});
