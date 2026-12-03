// Edge Function: envia push via Expo quando o banco recebe uma mensagem ou sessão.
// Deploy: supabase functions deploy send-push --no-verify-jwt

type Row = Record<string, any>;

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-webhook-secret',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const SB_URL = (Deno.env.get('SUPABASE_URL') ?? '').replace(/\/$/, '');
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const WEBHOOK_SECRET = Deno.env.get('PUSH_WEBHOOK_SECRET') ?? '';
const EXPO_SEND_URL = 'https://exp.host/--/api/v2/push/send';
const EXPO_RECEIPTS_URL = 'https://exp.host/--/api/v2/push/getReceipts';

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'content-type': 'application/json' },
  });
}

function authHeaders() {
  return {
    apikey: SERVICE_KEY,
    Authorization: `Bearer ${SERVICE_KEY}`,
    Accept: 'application/json',
  };
}

async function rest(path: string): Promise<Row[]> {
  const response = await fetch(`${SB_URL}/rest/v1/${path}`, { headers: authHeaders() });
  if (!response.ok) throw new Error(`Supabase ${response.status}: ${await response.text()}`);
  const data = await response.json();
  return Array.isArray(data) ? data : data ? [data] : [];
}

async function profileName(id?: string | null): Promise<string | null> {
  if (!id) return null;
  const rows = await rest(`profiles?id=eq.${encodeURIComponent(id)}&select=name`);
  return rows[0]?.name ?? null;
}

async function studentById(id?: string | null): Promise<Row | null> {
  if (!id) return null;
  const rows = await rest(`students?id=eq.${encodeURIComponent(id)}&select=id,name,profile_id,coach_id`);
  return rows[0] ?? null;
}

function formatDuration(seconds: number) {
  const total = Math.max(0, Math.round(seconds || 0));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  return hours
    ? `${hours}h ${String(minutes).padStart(2, '0')}min`
    : `${minutes}:${String(secs).padStart(2, '0')}`;
}

function messagePreview(record: Row) {
  const text = String(record.body ?? '').trim();
  if (text) return text.length > 180 ? `${text.slice(0, 177)}...` : text;
  if (record.attachment_name) return `📎 ${record.attachment_name}`;
  return 'Nova mensagem';
}

async function removeInvalidToken(token: string) {
  try {
    await fetch(`${SB_URL}/rest/v1/push_tokens?token=eq.${encodeURIComponent(token)}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
  } catch {
    // Token inválido não deve derrubar o envio para os outros dispositivos.
  }
}

async function cleanupInvalidTokens(tickets: Map<string, Row>) {
  const ids = [...tickets.values()].map((ticket) => ticket?.id).filter(Boolean);
  if (!ids.length) return;
  try {
    const response = await fetch(EXPO_RECEIPTS_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ids }),
    });
    if (!response.ok) return;
    const payload = await response.json();
    const receipts = payload?.data ?? {};
    for (const [token, ticket] of tickets.entries()) {
      const receipt = receipts[ticket?.id];
      if (receipt?.status === 'error' && receipt?.details?.error === 'DeviceNotRegistered') {
        await removeInvalidToken(token);
      }
    }
  } catch {
    // Receipts são uma limpeza best-effort.
  }
}

async function pushToProfile(profileId: string, notification: {
  title: string;
  body: string;
  channelId: string;
  data: Row;
}) {
  const tokens = await rest(`push_tokens?select=token&profile_id=eq.${encodeURIComponent(profileId)}`);
  const recipients = tokens.map((row) => String(row.token ?? '')).filter(Boolean);
  if (!recipients.length) return;

  const tickets = new Map<string, Row>();
  for (let index = 0; index < recipients.length; index += 100) {
    const chunk = recipients.slice(index, index + 100);
    const response = await fetch(EXPO_SEND_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify(chunk.map((token) => ({
        to: token,
        title: notification.title,
        body: notification.body,
        sound: 'default',
        badge: 1,
        priority: 'high',
        channelId: notification.channelId,
        data: notification.data,
      }))),
    });
    if (!response.ok) throw new Error(`Expo ${response.status}: ${await response.text()}`);
    const payload = await response.json();
    const results = Array.isArray(payload?.data) ? payload.data : [];
    results.forEach((ticket: Row, i: number) => {
      if (chunk[i]) tickets.set(chunk[i], ticket);
    });
  }
  await cleanupInvalidTokens(tickets);
}

async function handleMessage(record: Row) {
  const studentId = record.student_id;
  const student = await studentById(studentId);
  if (!student) return;

  const fromCoach = record.sender_role === 'coach';
  const recipient = fromCoach ? student.profile_id : student.coach_id;
  if (!recipient) return;

  const sender = fromCoach
    ? (await profileName(student.coach_id)) ?? 'Seu Personal'
    : student.name ?? 'Aluno';

  await pushToProfile(recipient, {
    title: fromCoach ? `${sender} respondeu` : `${sender} enviou uma mensagem`,
    body: messagePreview(record),
    channelId: 'messages',
    data: { screen: 'ChatRoom', studentId, url: `vsfit://chat/${studentId}` },
  });
}

async function handleSession(record: Row) {
  const studentId = record.student_id;
  const student = await studentById(studentId);
  if (!student?.coach_id) return;

  const details = [String(record.title ?? 'Treino')];
  const volume = Number(record.volume_kg ?? 0);
  const duration = Number(record.duration_s ?? 0);
  if (volume > 0) details.push(`${Math.round(volume)} kg`);
  if (duration > 0) details.push(formatDuration(duration));
  if (record.partial) details.push('parcial');

  await pushToProfile(student.coach_id, {
    title: `${student.name ?? 'Aluno'} finalizou o treino`,
    body: details.join(' · '),
    channelId: 'workouts',
    data: { screen: 'ChatRoom', studentId, sessionId: record.id, url: `vsfit://chat/${studentId}` },
  });
}

async function handleWorkoutPublication(record: Row) {
  const student = await studentById(record.student_id);
  if (!student?.profile_id) return;

  await pushToProfile(student.profile_id, {
    title: 'Novo treino disponível',
    body: String(record.title ?? 'Seu personal publicou um treino.'),
    channelId: 'workouts',
    data: {
      screen: 'WorkoutDetail',
      workoutId: record.id,
      url: `vsfit://workout/${record.id}`,
    },
  });
}

async function handleProgramPublication(record: Row) {
  if (!record.student_id) return;
  await pushToProfile(String(record.student_id), {
    title: 'Novo programa disponível',
    body: String(record.name ?? 'Seu personal publicou um programa.'),
    channelId: 'workouts',
    data: {
      screen: 'Plans',
      programId: record.id,
      url: 'vsfit://plans',
    },
  });
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  if (!SB_URL || !SERVICE_KEY || !WEBHOOK_SECRET) {
    console.error('Configuração ausente: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY ou PUSH_WEBHOOK_SECRET.');
    return json({ error: 'Edge Function não configurada.' }, 500);
  }
  if (request.headers.get('x-webhook-secret') !== WEBHOOK_SECRET) {
    return json({ error: 'Unauthorized' }, 401);
  }

  try {
    const payload = await request.json() as { type?: string; record?: Row };
    const record = payload.record ?? {};
    if (payload.type === 'message') await handleMessage(record);
    else if (payload.type === 'session') await handleSession(record);
    else if (payload.type === 'workout_publication') await handleWorkoutPublication(record);
    else if (payload.type === 'program_publication') await handleProgramPublication(record);
    else return json({ error: 'Unknown event type' }, 400);
    return json({ ok: true });
  } catch (error) {
    console.error('Falha ao enviar push:', error);
    return json({ error: 'Falha ao enviar push.' }, 500);
  }
});
