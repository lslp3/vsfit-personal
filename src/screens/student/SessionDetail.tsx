import React from 'react';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRoute } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { F } from '../../theme';
import { useApp } from '../../state/appStore';
import { fmtDate, fmtKg, fmtVol, TECHS } from '../../domain/library';
import { SetLog, Workout } from '../../domain/types';

function plannedLoad(workout: Workout | undefined, log: SetLog): number | null {
  if (!workout) return null;
  const item = workout.items.find((it) => it.exId === log.exId || it.partnerId === log.exId);
  if (!item) return null;
  return item.exId === log.exId ? item.load : item.loadB;
}

interface LogGroup {
  ei: number;
  exId: string;
  name: string;
  tech: SetLog['tech'];
  logs: SetLog[];
}

export default function SessionDetail() {
  const insets = useSafeAreaInsets();
  const route = useRoute<any>();
  const sessionId = (route.params as { sessionId?: string } | undefined)?.sessionId;
  const { sessions, workouts, progressPhotos } = useApp();

  const session = sessions.find((s) => s.id === sessionId);
  const workout = workouts.find((w) => w.id === session?.workoutId);

  const groups = React.useMemo<LogGroup[]>(() => {
    const list: LogGroup[] = [];
    session?.logs.forEach((log) => {
      const found = list.find((g) => g.ei === log.ei && g.exId === log.exId);
      if (found) found.logs.push(log);
      else list.push({ ei: log.ei, exId: log.exId, name: log.exName, tech: log.tech, logs: [log] });
    });
    return list;
  }, [session]);

  const photos = React.useMemo(() => {
    if (!session) return [];
    return progressPhotos.filter((p) => {
      if (p.studentId !== session.studentId || !p.imageUrl) return false;
      const ts = new Date(`${p.measuredOn}T12:00:00`).getTime();
      return Number.isFinite(ts) && Math.abs(ts - session.ts) <= 7 * 86400000;
    });
  }, [progressPhotos, session]);

  if (!session) {
    return (
      <View style={[sd.root, sd.missing]}>
        <Ionicons name="alert-circle-outline" size={30} color="#8E8E93" />
        <Text style={sd.missingLabel}>Sessão não encontrada.</Text>
      </View>
    );
  }

  const minutes = Math.max(1, Math.round(session.duration / 60));

  return (
    <ScrollView
      style={sd.root}
      contentContainerStyle={[sd.content, { paddingBottom: insets.bottom + 48 }]}
    >
      <View style={sd.hero}>
        <Text style={sd.heroTitle}>{session.title}</Text>
        <Text style={sd.heroSub}>
          {fmtDate(session.ts)}{session.partial ? ' · sessão parcial' : ''}
        </Text>
        <View style={sd.metricRow}>
          {[
            [`${minutes} min`, 'TEMPO'],
            [`${fmtVol(session.volume)} kg`, 'VOLUME'],
            [String(session.sets), 'SÉRIES'],
            [session.rpeAvg != null ? String(session.rpeAvg).replace('.', ',') : '—', 'RPE'],
          ].map(([value, label]) => (
            <View key={label} style={sd.metricCard}>
              <Text style={sd.metricValue} numberOfLines={1}>{value}</Text>
              <Text style={sd.metricLabel}>{label}</Text>
            </View>
          ))}
        </View>
      </View>

      <View style={sd.sectionHead}>
        <Ionicons name="barbell-outline" size={16} color="#E8112D" />
        <Text style={sd.sectionTitle}>EXERCÍCIOS REALIZADOS</Text>
      </View>

      {groups.map((group, gi) => (
        <View key={`${group.ei}-${group.exId}-${gi}`} style={sd.groupCard}>
          <View style={sd.groupHead}>
            <Text style={sd.groupName} numberOfLines={1}>{group.name}</Text>
            <Text style={[sd.techLabel, { color: TECHS[group.tech]?.color ?? '#8E8E93' }]}>
              {TECHS[group.tech]?.short ?? '—'}
            </Text>
          </View>
          {group.logs.map((log, li) => {
            const planned = plannedLoad(workout, log);
            const diff = planned != null ? Math.round((log.load - planned) * 10) / 10 : null;
            return (
              <View key={li} style={sd.logRow}>
                <Text style={sd.logLabel} numberOfLines={1}>{log.label}</Text>
                <Text style={sd.logDetail}>
                  {log.tech === 'iso' ? `${log.secs ?? 0}s segurado` : `${log.reps} reps`}
                </Text>
                {!!log.load && (
                  <View style={sd.loadBlock}>
                    <Text style={sd.loadReal}>{fmtKg(log.load)} kg</Text>
                    {planned != null && (
                      <Text style={[sd.loadPlanned, diff !== 0 && sd.loadChanged]}>
                        {diff === 0 ? 'conforme prescrito' : `${diff! > 0 ? '+' : ''}${fmtKg(diff!)} vs prescrito ${fmtKg(planned)} kg`}
                      </Text>
                    )}
                  </View>
                )}
              </View>
            );
          })}
        </View>
      ))}
      {!groups.length && (
        <View style={sd.groupCard}>
          <Text style={sd.emptyLog}>Nenhum exercício registrado nesta sessão.</Text>
        </View>
      )}

      {!!photos.length && (
        <>
          <View style={sd.sectionHead}>
            <Ionicons name="images-outline" size={16} color="#E8112D" />
            <Text style={sd.sectionTitle}>FOTOS DO PERÍODO</Text>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={sd.photoRow}>
            {photos.map((photo) => (
              <View key={photo.id} style={sd.photoCard}>
                <Image source={{ uri: photo.imageUrl }} style={sd.photo} resizeMode="cover" />
                <Text style={sd.photoLabel}>{photo.measuredOn.split('-').reverse().join('/')}</Text>
              </View>
            ))}
          </ScrollView>
        </>
      )}
    </ScrollView>
  );
}

const sd = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0A0B0E' },
  content: { paddingHorizontal: 20, paddingTop: 16 },
  hero: {
    backgroundColor: '#141519', borderWidth: 1, borderColor: '#2A2B30',
    borderRadius: 16, padding: 16,
  },
  heroTitle: { color: '#FFFFFF', fontFamily: F.disp, fontSize: 18, fontWeight: '700' },
  heroSub: { color: '#8E8E93', fontFamily: F.body, fontSize: 12.5, marginTop: 5 },
  metricRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 },
  metricCard: {
    flexGrow: 1, flexBasis: 68, minWidth: 68,
    backgroundColor: '#1C1D22', borderWidth: 1, borderColor: '#2A2B30',
    borderRadius: 12, padding: 10, alignItems: 'center',
  },
  metricValue: { color: '#FFFFFF', fontFamily: F.bodyB, fontSize: 13, fontWeight: '700' },
  metricLabel: { color: '#8E8E93', fontFamily: F.bodyB, fontSize: 9, letterSpacing: 0.8, marginTop: 4 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 22, marginBottom: 10 },
  sectionTitle: { color: '#8E8E93', fontFamily: F.bodyB, fontSize: 11, letterSpacing: 1 },
  groupCard: {
    backgroundColor: '#141519', borderWidth: 1, borderColor: '#2A2B30',
    borderRadius: 16, padding: 16, marginBottom: 12,
  },
  groupHead: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: '#2A2B30' },
  groupName: { flex: 1, color: '#FFFFFF', fontFamily: F.bodyB, fontSize: 15, fontWeight: '700' },
  techLabel: { fontFamily: F.bodyS, fontSize: 11 },
  logRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, paddingTop: 10 },
  logLabel: { color: '#D1D5DB', fontFamily: F.bodyS, fontSize: 12, minWidth: 82 },
  logDetail: { color: '#FFFFFF', fontFamily: F.body, fontSize: 12.5 },
  loadBlock: { marginLeft: 'auto', alignItems: 'flex-end' },
  loadReal: { color: '#22C55E', fontFamily: F.bodyB, fontSize: 12.5, fontWeight: '700' },
  loadPlanned: { color: '#8E8E93', fontFamily: F.body, fontSize: 10.5, marginTop: 2 },
  loadChanged: { color: '#D1D5DB' },
  emptyLog: { color: '#8E8E93', fontFamily: F.body, fontSize: 13, textAlign: 'center' },
  photoRow: { gap: 10 },
  photoCard: {
    width: 132, backgroundColor: '#141519', borderWidth: 1, borderColor: '#2A2B30',
    borderRadius: 12, padding: 6,
  },
  photo: { width: '100%', aspectRatio: 0.82, borderRadius: 8, backgroundColor: '#1C1D22' },
  photoLabel: { color: '#8E8E93', fontFamily: F.body, fontSize: 10.5, textAlign: 'center', marginTop: 6 },
  missing: { alignItems: 'center', justifyContent: 'center', gap: 10 },
  missingLabel: { color: '#8E8E93', fontFamily: F.body, fontSize: 14 },
});
