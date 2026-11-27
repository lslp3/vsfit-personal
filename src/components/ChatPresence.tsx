import React from 'react';
import { AppState } from 'react-native';
import { supabase } from '../data/client';
import { useApp } from '../state/appStore';
import { usePresence } from '../state/presenceStore';

type PresenceChannel = ReturnType<NonNullable<typeof supabase>['channel']>;

/**
 * Presenca do chat. Um unico canal por identidade, com todos os callbacks
 * registrados ANTES de subscribe() e remoção concluída antes de reconectar.
 * Falhas de rede são silenciosas: nao poluem o log nem derrubam a interface.
 */
export default function ChatPresence() {
  const mode = useApp((state) => state.mode);
  const role = useApp((state) => state.role);
  const activeStudentId = useApp((state) => state.activeStudentId);
  const students = useApp((state) => state.students);
  const [isForeground, setIsForeground] = React.useState(AppState.currentState === 'active');
  const setPresence = usePresence((state) => state.setPresence);
  const setConnected = usePresence((state) => state.setConnected);
  const clear = usePresence((state) => state.clear);

  React.useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      setIsForeground(nextState === 'active');
    });
    return () => subscription.remove();
  }, []);

  // Chave estavel: nao recria o canal quando o array de alunos e substituido
  // por atualizacoes sem relacao com o vinculo de presença.
  const coachId = role === 'student'
    ? students.find((item) => item.id === activeStudentId)?.coachId ?? students[0]?.coachId ?? ''
    : '';
  const rosterKey = students
    .filter((item) => item.profileId)
    .map((item) => `${item.id}:${item.profileId}`)
    .join('|');
  const identityKey = role === 'coach' ? 'coach' : `${coachId}|${rosterKey}`;

  React.useEffect(() => {
    let cancelled = false;
    let currentChannel: PresenceChannel | undefined;
    let reconnectTimer: ReturnType<typeof setTimeout> | undefined;
    let deliveryTimer: ReturnType<typeof setInterval> | undefined;
    let reconnectDelay = 1500;
    let connectionId = 0;
    let removing: Promise<void> = Promise.resolve();

    const safeRemove = (channel?: PresenceChannel): Promise<void> => {
      if (!channel || !supabase) return Promise.resolve();
      return supabase.removeChannel(channel)
        .then(() => undefined)
        .catch(() => undefined);
    };

    const scheduleReconnect = () => {
      setConnected(false);
      setPresence(false, []);
      if (deliveryTimer) {
        clearInterval(deliveryTimer);
        deliveryTimer = undefined;
      }
      if (cancelled || reconnectTimer) return;

      const oldChannel = currentChannel;
      const id = connectionId;
      currentChannel = undefined;

      // Nunca cria um canal novo enquanto o antigo ainda esta sendo removido.
      removing = removing.then(() => safeRemove(oldChannel)).then(() => {
        if (cancelled || id !== connectionId) return;
        reconnectTimer = setTimeout(() => {
          reconnectTimer = undefined;
          if (!cancelled) void connect().catch(() => {
            if (!cancelled) scheduleReconnect();
          });
        }, reconnectDelay);
        reconnectDelay = Math.min(reconnectDelay * 2, 30000);
      });
    };

    const connect = async (): Promise<void> => {
      if (cancelled || !supabase || mode !== 'supabase' || !isForeground) {
        clear();
        return;
      }

      const { data, error } = await supabase.auth.getUser();
      if (cancelled) return;
      if (error || !data.user) {
        clear();
        return;
      }

      const state = useApp.getState();
      const student = role === 'student'
        ? state.students.find((item) => item.id === state.activeStudentId) ?? state.students[0]
        : undefined;
      const targetCoachId = role === 'coach' ? data.user.id : student?.coachId;
      if (!targetCoachId) {
        clear();
        return;
      }

      await removing;
      if (cancelled) return;

      const userId = data.user.id;
      const channel = supabase.channel(`coach-presence:${targetCoachId}`, {
        config: { private: true, presence: { key: userId } },
      });
      currentChannel = channel;
      const id = ++connectionId;

      const syncPresence = () => {
        if (cancelled || id !== connectionId || currentChannel !== channel) return;
        const participants = Object.values(channel.presenceState())
          .flat() as { userId?: string }[];
        const participantIds = new Set(
          participants.map((participant) => participant.userId).filter(Boolean),
        );
        const roster = useApp.getState().students;
        setPresence(
          role === 'student' && participantIds.has(targetCoachId),
          roster.filter((item) => item.profileId && participantIds.has(item.profileId)).map((item) => item.id),
        );
      };

      // ORDEM OBRIGATORIA: todos os callbacks de presence antes de subscribe().
      channel
        .on('presence', { event: 'sync' }, syncPresence)
        .on('presence', { event: 'join' }, syncPresence)
        .on('presence', { event: 'leave' }, syncPresence)
        .subscribe((status) => {
          if (cancelled || id !== connectionId || currentChannel !== channel) return;

          if (status === 'SUBSCRIBED') {
            reconnectDelay = 1500;
            setConnected(true);
            syncPresence();

            void (async () => {
              try {
                const trackStatus = await channel.track({ userId });
                if (trackStatus !== 'ok' && !cancelled && id === connectionId) {
                  scheduleReconnect();
                  return;
                }
              } catch {
                if (!cancelled && id === connectionId) scheduleReconnect();
                return;
              }

              if (cancelled || id !== connectionId) return;
              const markDelivered = () => {
                void useApp.getState().markMyMessagesDelivered().catch(() => undefined);
              };
              markDelivered();
              if (!deliveryTimer) deliveryTimer = setInterval(markDelivered, 5000);
            })();
          } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
            scheduleReconnect();
          }
        });
    };

    void connect().catch(() => {
      if (!cancelled) {
        clear();
        scheduleReconnect();
      }
    });

    return () => {
      cancelled = true;
      connectionId += 1;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (deliveryTimer) clearInterval(deliveryTimer);
      clear();
      const oldChannel = currentChannel;
      currentChannel = undefined;
      void safeRemove(oldChannel);
    };
  }, [activeStudentId, clear, identityKey, isForeground, mode, role, setConnected, setPresence]);

  return null;
}
