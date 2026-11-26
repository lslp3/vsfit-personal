import React from 'react';
import { AppState } from 'react-native';
import { supabase } from '../data/client';
import { useApp } from '../state/appStore';
import { usePresence } from '../state/presenceStore';

export default function ChatPresence() {
  const { mode, role, students, activeStudentId } = useApp();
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

  React.useEffect(() => {
    let cancelled = false;
    let channel: ReturnType<NonNullable<typeof supabase>['channel']> | undefined;
    let reconnectTimer: ReturnType<typeof setTimeout> | undefined;
    let deliveryTimer: ReturnType<typeof setInterval> | undefined;
    let reconnectDelay = 1500;
    let connect: () => Promise<void>;

    const scheduleReconnect = (status: string) => {
      setConnected(false);
      setPresence(false, []);
      if (deliveryTimer) {
        clearInterval(deliveryTimer);
        deliveryTimer = undefined;
      }
      if (reconnectTimer || cancelled) return;
      console.warn(`A conexão de presença do chat foi interrompida (${status}); tentando reconectar.`);
      const oldChannel = channel;
      channel = undefined;
      if (oldChannel && supabase) {
        void supabase.removeChannel(oldChannel).then((removeStatus) => {
          if (removeStatus !== 'ok' && removeStatus !== 'timed out') {
            console.warn('Não foi possível encerrar o canal anterior de presença:', removeStatus);
          }
        }).catch((error) => console.warn('Não foi possível encerrar o canal anterior de presença:', error));
      }
      reconnectTimer = setTimeout(() => {
        reconnectTimer = undefined;
        if (cancelled) return;
        void connect().catch((error) => {
          if (!cancelled) {
            console.error('Não foi possível reconectar a presença do chat:', error);
            scheduleReconnect('erro de conexão');
          }
        });
      }, reconnectDelay);
      reconnectDelay = Math.min(reconnectDelay * 2, 30000);
    };

    connect = async () => {
      if (!supabase || mode !== 'supabase' || !isForeground) {
        clear();
        return;
      }

      const { data, error } = await supabase.auth.getUser();
      if (cancelled) return;
      if (error) {
        clear();
        console.error('Não foi possível iniciar a presença do chat:', error.message);
        return;
      }
      if (!data.user) {
        clear();
        return;
      }

      const student = role === 'student'
        ? students.find((item) => item.id === activeStudentId) ?? students[0]
        : undefined;
      const coachId = role === 'coach' ? data.user.id : student?.coachId;
      if (!coachId) {
        clear();
        return;
      }

      channel = supabase.channel(`coach-presence:${coachId}`, {
        config: { private: true, presence: { key: data.user.id } },
      });

      const syncPresence = () => {
        if (!channel) return;
        const participants = Object.values(channel.presenceState())
          .flat() as { userId?: string }[];
        const participantIds = new Set(participants.map((participant) => participant.userId).filter(Boolean));
        setPresence(
          role === 'student' && participantIds.has(coachId),
          students.filter((item) => item.profileId && participantIds.has(item.profileId)).map((item) => item.id),
        );
      };

      channel
        .on('presence', { event: 'sync' }, syncPresence)
        .on('presence', { event: 'join' }, syncPresence)
        .on('presence', { event: 'leave' }, syncPresence)
        .subscribe(async (status) => {
          if (cancelled) return;
          if (status === 'SUBSCRIBED') {
            reconnectDelay = 1500;
            setConnected(true);
            syncPresence();
            if (channel) {
              let tracked = false;
              try {
                const trackStatus = await channel.track({ userId: data.user.id });
                tracked = trackStatus === 'ok';
                if (!tracked && !cancelled) scheduleReconnect(`track ${trackStatus}`);
              } catch (trackError) {
                if (!cancelled) {
                  console.warn('Não foi possível publicar presença no chat:', trackError);
                  scheduleReconnect('falha ao publicar presença');
                }
              }
              if (tracked && !cancelled) {
                const markDelivered = () => {
                  void useApp.getState().markMyMessagesDelivered().catch((error) => {
                    console.error('Não foi possível marcar mensagens como entregues:', error);
                  });
                };
                markDelivered();
                if (!deliveryTimer) deliveryTimer = setInterval(markDelivered, 5000);
              }
            }
          } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
            scheduleReconnect(status);
          }
        });
    };

    void connect().catch((error) => {
      if (cancelled) return;
      clear();
      console.error('Não foi possível iniciar a presença do chat:', error);
    });

    return () => {
      cancelled = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (deliveryTimer) clearInterval(deliveryTimer);
      clear();
      if (channel && supabase) {
        void supabase.removeChannel(channel).then((status) => {
          if (status !== 'ok' && status !== 'timed out') {
            console.warn('Não foi possível encerrar a presença do chat:', status);
          }
        }).catch((error) => {
          console.error('Não foi possível encerrar a presença do chat:', error);
        });
      }
    };
  }, [activeStudentId, clear, isForeground, mode, role, setConnected, setPresence, students]);

  return null;
}
