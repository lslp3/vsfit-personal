import React from 'react';
import { Image, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system';
import { Audio, AVPlaybackStatus, ResizeMode, Video } from 'expo-av';
import * as ImagePicker from 'expo-image-picker';
import * as Sharing from 'expo-sharing';
import { Avatar, Card, Empty, Input, Row, Screen } from '../components/ui';
import { useApp } from '../state/appStore';
import { Message, PendingMessageAttachment, Student } from '../domain/types';
import { C, F, S, T, alpha } from '../theme';
import { toast } from '../state/uiStore';
import { usePresence } from '../state/presenceStore';

type InboxTab = 'conversations' | 'notifications' | 'all';
const MAX_ATTACHMENT_SIZE = 25 * 1024 * 1024;
const MAX_ATTACHMENT_LABEL = '25 MB';

function inferMimeType(fileName: string, provided?: string | null) {
  if (provided && provided !== 'application/octet-stream') return provided === 'image/jpg' ? 'image/jpeg' : provided;
  const extension = fileName.split('.').pop()?.toLowerCase();
  const byExtension: Record<string, string> = {
    jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif',
    heic: 'image/heic', heif: 'image/heif', mp4: 'video/mp4', mov: 'video/quicktime', m4v: 'video/x-m4v',
    '3gp': 'video/3gpp', mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', wav: 'audio/wav',
    ogg: 'audio/ogg', pdf: 'application/pdf', doc: 'application/msword',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    ppt: 'application/vnd.ms-powerpoint',
    pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    txt: 'text/plain', csv: 'text/csv', rtf: 'application/rtf',
  };
  return extension ? byExtension[extension] ?? provided ?? 'application/octet-stream' : provided ?? 'application/octet-stream';
}

function attachmentKind(mimeType: string): PendingMessageAttachment['kind'] {
  if (mimeType.startsWith('image/')) return 'image';
  if (mimeType.startsWith('video/')) return 'video';
  if (mimeType.startsWith('audio/')) return 'audio';
  return 'document';
}

function fileSizeLabel(size: number) {
  if (size < 1024 * 1024) return `${Math.max(1, Math.round(size / 1024))} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

const timeLabel = (timestamp: number) => {
  const date = new Date(timestamp);
  const today = new Date();
  if (date.toDateString() === today.toDateString()) {
    return date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  }
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) return 'Ontem';
  return date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
};

export default function Messages() {
  const { role, coach, students, messages, activeStudentId, sendMessage, syncThread, markMessagesRead } = useApp();
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [tab, setTab] = React.useState<InboxTab>('conversations');
  const [query, setQuery] = React.useState('');
  const [text, setText] = React.useState('');
  const [sending, setSending] = React.useState(false);
  const [uploadingAttachment, setUploadingAttachment] = React.useState(false);
  const [recording, setRecording] = React.useState(false);
  const recordingRef = React.useRef<Audio.Recording | null>(null);

  const studentId = selectedId;
  const student = students.find((item) => item.id === studentId);
  const thread = messages
    .filter((message) => message.studentId === studentId)
    .sort((a, b) => a.ts - b.ts);

  const inbox = React.useMemo(() => {
    const term = query.trim().toLocaleLowerCase('pt-BR');
    return students
      .filter((item) => role === 'coach' || item.id === activeStudentId)
      .map((item) => {
        const threadMessages = messages
          .filter((message) => message.studentId === item.id)
          .sort((a, b) => b.ts - a.ts);
        return { student: item, latest: threadMessages[0] };
      })
      .filter(({ student: item, latest }) => {
        if (tab === 'conversations' && !latest) return false;
        if (tab === 'notifications' && (!latest || latest.senderRole === role)) return false;
        return !term || item.name.toLocaleLowerCase('pt-BR').includes(term)
          || latest?.text.toLocaleLowerCase('pt-BR').includes(term);
      })
      .sort((a, b) => (b.latest?.ts ?? 0) - (a.latest?.ts ?? 0));
  }, [activeStudentId, messages, query, role, tab]);

  const openConversation = (item: Student) => {
    setSelectedId(item.id);
  };

  React.useEffect(() => {
    if (!selectedId) return;
    let active = true;
    const syncConversation = async () => {
      try {
        await syncThread(selectedId);
        if (active) await markMessagesRead(selectedId);
      } catch (error) {
        if (active) console.error('Não foi possível sincronizar a conversa:', error);
      }
    };
    void syncConversation();
    const timer = setInterval(() => { void syncConversation(); }, 4000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [markMessagesRead, selectedId, syncThread]);

  const submit = async () => {
    if (!text.trim() || !student || sending || uploadingAttachment || recording) return;
    setSending(true);
    try {
      await sendMessage(text.trim(), student.id);
      setText('');
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Não foi possível enviar a mensagem.', 'err');
    } finally {
      setSending(false);
    }
  };

  const sendAttachment = async (attachment: PendingMessageAttachment) => {
    if (!student || sending || uploadingAttachment) return;
    let preparedAttachment = attachment;
    if (!preparedAttachment.size) {
      const info = await FileSystem.getInfoAsync(preparedAttachment.uri);
      if (info.exists && 'size' in info) preparedAttachment = { ...preparedAttachment, size: info.size };
    }
    if (preparedAttachment.size > MAX_ATTACHMENT_SIZE) {
      toast(`O arquivo excede o limite de ${MAX_ATTACHMENT_LABEL}.`, 'err');
      return;
    }
    setUploadingAttachment(true);
    try {
      await sendMessage(text.trim(), student.id, preparedAttachment);
      setText('');
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Não foi possível enviar o anexo.', 'err');
    } finally {
      setUploadingAttachment(false);
    }
  };

  const chooseMedia = async () => {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        toast('Permita o acesso à galeria para anexar fotos ou vídeos.', 'err');
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.All,
        quality: 0.9,
        allowsEditing: false,
      });
      if (result.canceled) return;
      const asset = result.assets[0];
      if (!asset) return;
      const mimeType = inferMimeType(asset.fileName ?? 'arquivo', asset.mimeType);
      let size = asset.fileSize ?? 0;
      if (!size) {
        const info = await FileSystem.getInfoAsync(asset.uri);
        if (info.exists && 'size' in info) size = info.size;
      }
      await sendAttachment({
        uri: asset.uri,
        name: asset.fileName || `arquivo-${Date.now()}`,
        mimeType,
        size,
        kind: asset.type === 'video' ? 'video' : attachmentKind(mimeType),
      });
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Não foi possível selecionar a foto ou o vídeo.', 'err');
    }
  };

  const chooseDocument = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: [
          'audio/*', 'application/pdf', 'application/msword',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'application/vnd.ms-powerpoint', 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
          'text/plain', 'text/csv', 'application/rtf',
        ],
        copyToCacheDirectory: true,
      });
      if (result.canceled) return;
      const file = result.assets[0];
      const mimeType = inferMimeType(file.name, file.mimeType);
      await sendAttachment({
        uri: file.uri,
        name: file.name,
        mimeType,
        size: file.size ?? 0,
        kind: attachmentKind(mimeType),
      });
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Não foi possível selecionar o arquivo.', 'err');
    }
  };

  const toggleRecording = async () => {
    if (recordingRef.current) {
      const current = recordingRef.current;
      recordingRef.current = null;
      setRecording(false);
      try {
        await current.stopAndUnloadAsync();
        await Audio.setAudioModeAsync({ allowsRecordingIOS: false });
        const uri = current.getURI();
        if (!uri) throw new Error('Não foi possível concluir a gravação.');
        const info = await FileSystem.getInfoAsync(uri);
        const size = info.exists && 'size' in info ? info.size : 0;
        await sendAttachment({
          uri,
          name: `audio-${Date.now()}.m4a`,
          mimeType: 'audio/mp4',
          size,
          kind: 'audio',
        });
      } catch (error) {
        toast(error instanceof Error ? error.message : 'Não foi possível salvar o áudio gravado.', 'err');
      }
      return;
    }

    try {
      const permission = await Audio.requestPermissionsAsync();
      if (!permission.granted) {
        toast('Permita o acesso ao microfone para gravar um áudio.', 'err');
        return;
      }
      await Audio.setAudioModeAsync({ allowsRecordingIOS: true, playsInSilentModeIOS: true });
      const created = await Audio.Recording.createAsync(Audio.RecordingOptionsPresets.HIGH_QUALITY);
      recordingRef.current = created.recording;
      setRecording(true);
    } catch (error) {
      await Audio.setAudioModeAsync({ allowsRecordingIOS: false });
      toast(error instanceof Error ? error.message : 'Não foi possível iniciar a gravação.', 'err');
    }
  };

  React.useEffect(() => () => {
    const current = recordingRef.current;
    recordingRef.current = null;
    if (current) {
      void current.stopAndUnloadAsync().catch((error) => console.error('Falha ao encerrar gravação de áudio:', error));
    }
  }, []);

  if (student) {
    return (
      <KeyboardAvoidingView
        style={{ flex: 1, backgroundColor: C.bg }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Conversation
          student={student}
          messages={thread}
          role={role}
          coachName={coach.name}
          text={text}
          setText={setText}
          sending={sending}
          onBack={() => setSelectedId(null)}
          onSubmit={() => { void submit(); }}
          onChooseMedia={() => { void chooseMedia(); }}
          onChooseDocument={() => { void chooseDocument(); }}
          onToggleRecording={() => { void toggleRecording(); }}
          recording={recording}
          uploadingAttachment={uploadingAttachment}
        />
      </KeyboardAvoidingView>
    );
  }

  return (
    <Screen>
      <>
          <Row gap={9} style={{ marginTop: 1 }}>
            <View style={{ width: 30, height: 30, borderRadius: 9, backgroundColor: alpha(C.orange, 0.14), alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="chatbubble-ellipses" size={17} color={C.orange} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[T.hero, { fontSize: 24, lineHeight: 28 }]}>Chat</Text>
              <Text style={[T.tiny, { marginTop: 1 }]}>{role === 'coach' ? 'Conecte-se com seus alunos' : `Converse com ${coach.name || 'seu personal'}`}</Text>
            </View>
          </Row>

          <Row gap={5} style={{ marginTop: S.md, padding: 4, borderRadius: 99, backgroundColor: C.s1, borderWidth: 1, borderColor: C.line }}>
            <InboxTabButton label="Conversas" selected={tab === 'conversations'} onPress={() => setTab('conversations')} />
            <InboxTabButton label="Notificações" selected={tab === 'notifications'} onPress={() => setTab('notifications')} />
            <InboxTabButton label="Todos" selected={tab === 'all'} onPress={() => setTab('all')} />
          </Row>

          <View style={{ marginTop: S.md }}>
            <Ionicons name="search" size={16} color={C.dim} style={{ position: 'absolute', left: 13, top: 13, zIndex: 1 }} />
            <Input
              value={query}
              onChangeText={setQuery}
              placeholder="Buscar conversa..."
              style={{ height: 42, borderRadius: 99, paddingLeft: 38 }}
              accessibilityLabel="Buscar conversas"
            />
          </View>

          <View style={{ gap: 2, marginTop: 9 }}>
            {inbox.length ? inbox.map(({ student: item, latest }) => (
              <ConversationRow
                key={item.id}
                student={item}
                latest={latest}
                role={role}
                onPress={() => openConversation(item)}
              />
            )) : (
              <Card style={{ marginTop: S.md, padding: 10 }}>
                <Empty
                  icon={tab === 'notifications' ? 'notifications-outline' : 'chatbubble-ellipses-outline'}
                  title={tab === 'notifications' ? 'Nenhuma mensagem recebida' : 'Nenhuma conversa encontrada'}
                  body={tab === 'all' ? 'As conversas com seus alunos aparecerão aqui.' : 'Tente outra busca ou confira a aba Todos.'}
                />
              </Card>
            )}
          </View>
      </>
    </Screen>
  );
}

function InboxTabButton({
  label, selected, onPress,
}: {
  label: string; selected: boolean; onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={{
        flex: 1, height: 34, borderRadius: 99, paddingHorizontal: 5,
        backgroundColor: selected ? C.orange : 'transparent',
        alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 4,
      }}
    >
      <Text numberOfLines={1} style={{ fontFamily: F.bodyS, fontSize: 10, color: selected ? '#fff' : C.mut }}>{label}</Text>
    </Pressable>
  );
}

function ConversationRow({
  student, latest, role, onPress,
}: {
  student: Student; latest?: Message; role: 'coach' | 'student'; onPress: () => void;
}) {
  const presenceConnected = usePresence((state) => state.connected);
  const onlineStudentIds = usePresence((state) => state.onlineStudentIds);
  const coachOnline = usePresence((state) => state.coachOnline);
  const online = role === 'coach' ? onlineStudentIds.includes(student.id) : coachOnline;
  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel={`${student.name}, ${presenceConnected ? online ? 'online' : 'offline' : 'status indisponível'}`}
      style={({ pressed }) => ({
        minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 10,
        paddingHorizontal: 3, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: C.line,
        opacity: pressed ? 0.72 : 1,
      })}
    >
      <View>
        <Avatar name={student.name} id={student.id} size={40} />
        <View style={{
                  position: 'absolute', right: -1, bottom: 0, width: 10, height: 10, borderRadius: 6,
                  backgroundColor: presenceConnected ? online ? C.green : C.dim : C.orange,
                  borderWidth: 1.5, borderColor: C.bg,
                }} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[T.body, { fontFamily: F.bodyS, color: C.tx, fontSize: 11.5 }]} numberOfLines={1}>{student.name}</Text>
        <Text style={[T.small, { fontSize: 10.5, lineHeight: 15, marginTop: 2 }]} numberOfLines={1}>
          {latest
            ? `${latest.senderRole === role ? 'Você: ' : ''}${latest.text || (latest.attachment ? `📎 ${latest.attachment.name}` : '')}`
            : 'Comece uma conversa'}
        </Text>
      </View>
      <View style={{ alignItems: 'flex-end', justifyContent: 'center', minWidth: 32, gap: 4 }}>
        {latest && <Text style={[T.tiny, { fontSize: 8.5 }]}>{timeLabel(latest.ts)}</Text>}
      </View>
    </Pressable>
  );
}

function Conversation({
  student, messages, role, coachName, text, setText, sending, onBack, onSubmit,
  onChooseMedia, onChooseDocument, onToggleRecording, recording, uploadingAttachment,
}: {
  student: Student;
  messages: Message[];
  role: 'coach' | 'student';
  coachName: string;
  text: string;
  setText: (value: string) => void;
  sending: boolean;
  onBack: () => void;
  onSubmit: () => void;
  onChooseMedia: () => void;
  onChooseDocument: () => void;
  onToggleRecording: () => void;
  recording: boolean;
  uploadingAttachment: boolean;
}) {
  const presenceConnected = usePresence((state) => state.connected);
  const onlineStudentIds = usePresence((state) => state.onlineStudentIds);
  const coachOnline = usePresence((state) => state.coachOnline);
  const peerOnline = role === 'coach' ? onlineStudentIds.includes(student.id) : coachOnline;
  const title = role === 'coach' ? student.name : coachName || 'Personal';
  const messageList = React.useRef<ScrollView>(null);
  return (
    <View style={{ flex: 1, minHeight: 0, paddingHorizontal: S.lg, paddingTop: S.lg, paddingBottom: S.md }}>
      <Row gap={9} style={{ paddingBottom: 11, borderBottomWidth: 1, borderBottomColor: C.line }}>
        <Pressable onPress={onBack} accessibilityLabel="Voltar às conversas" style={{ padding: 3 }}>
          <Ionicons name="arrow-back" size={21} color={C.tx} />
        </Pressable>
        <Avatar name={title} id={student.id} size={36} />
        <View style={{ flex: 1 }}>
          <Text style={[T.h3, { fontSize: 13 }]} numberOfLines={1}>{title}</Text>
          <Row gap={4}>
                      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: presenceConnected ? peerOnline ? C.green : C.dim : C.orange }} />
            <Text style={[T.tiny, { fontSize: 9 }]}>
              {presenceConnected ? peerOnline ? 'Online agora' : 'Offline' : 'Status indisponível'}
            </Text>
          </Row>
        </View>
      </Row>

      <ScrollView
        ref={messageList}
        style={{ flex: 1, minHeight: 0 }}
        contentContainerStyle={{ flexGrow: 1, gap: 9, paddingVertical: 13 }}
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={() => messageList.current?.scrollToEnd({ animated: true })}
      >
        {messages.length ? messages.map((message) => (
          <MessageBubble key={message.id} message={message} mine={message.senderRole === role} />
        )) : (
          <Empty icon="chatbubble-ellipses-outline" title="Comece a conversa" body="Envie uma mensagem para iniciar o acompanhamento." />
        )}
      </ScrollView>

      <Row gap={8} style={{ paddingTop: 9, borderTopWidth: 1, borderTopColor: C.line, alignItems: 'flex-end' }}>
        <Pressable
          onPress={onChooseMedia}
          disabled={uploadingAttachment || recording}
          accessibilityLabel="Anexar foto ou vídeo"
          style={{ width: 30, height: 38, alignItems: 'center', justifyContent: 'center', opacity: uploadingAttachment || recording ? 0.4 : 1 }}
        >
          <Ionicons name="image-outline" size={20} color={C.mut} />
        </Pressable>
        <Pressable
          onPress={onChooseDocument}
          disabled={uploadingAttachment || recording}
          accessibilityLabel="Anexar áudio ou documento"
          style={{ width: 30, height: 38, alignItems: 'center', justifyContent: 'center', opacity: uploadingAttachment || recording ? 0.4 : 1 }}
        >
          <Ionicons name="document-attach-outline" size={19} color={C.mut} />
        </Pressable>
        <Pressable
          onPress={onToggleRecording}
          disabled={uploadingAttachment}
          accessibilityLabel={recording ? 'Parar gravação de áudio' : 'Gravar áudio'}
          style={{ width: 30, height: 38, alignItems: 'center', justifyContent: 'center', opacity: uploadingAttachment ? 0.4 : 1 }}
        >
          <Ionicons name={recording ? 'stop-circle' : 'mic-outline'} size={20} color={recording ? C.red : C.mut} />
        </Pressable>
        <TextInput
          value={text}
          onChangeText={setText}
            editable={!uploadingAttachment && !recording}
          multiline
          placeholder="Digite sua mensagem..."
          placeholderTextColor={C.dim}
          style={{
            flex: 1, maxHeight: 100, minHeight: 38, borderRadius: 19, backgroundColor: C.s2,
            borderWidth: 1, borderColor: C.line2, paddingHorizontal: 14, paddingVertical: 9,
            color: C.tx, fontFamily: F.body, fontSize: 12, textAlignVertical: 'center',
          }}
          onSubmitEditing={onSubmit}
        />
        <Pressable
          onPress={onSubmit}
          disabled={!text.trim() || sending || uploadingAttachment || recording}
          accessibilityLabel="Enviar mensagem"
          style={{
            width: 37, height: 37, borderRadius: 19, backgroundColor: C.orange,
            alignItems: 'center', justifyContent: 'center', opacity: !text.trim() || sending || uploadingAttachment || recording ? 0.45 : 1,
          }}
        >
          <Ionicons name="send" size={16} color="#fff" />
        </Pressable>
      </Row>
      {(sending || uploadingAttachment || recording) && (
        <Text style={[T.tiny, { textAlign: 'center', marginTop: 4, color: recording ? C.red : C.dim }]}>
          {recording ? 'Gravando áudio · toque no botão vermelho para parar' : uploadingAttachment ? 'Enviando anexo...' : 'Enviando mensagem...'}
        </Text>
      )}
    </View>
  );
}

function MessageBubble({ message, mine }: { message: Message; mine: boolean }) {
  const time = new Date(message.ts).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  return (
    <View style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '86%' }}>
      <View style={{
        paddingHorizontal: 12, paddingVertical: 9, borderRadius: 15,
        borderBottomRightRadius: mine ? 4 : 15,
        borderBottomLeftRadius: mine ? 15 : 4,
        backgroundColor: mine ? C.orange : C.s2,
        borderWidth: 1, borderColor: mine ? C.orange : C.line2,
      }}>
        {!!message.text && <Text style={[T.body, { fontSize: 12.5, color: mine ? '#fff' : C.tx }]}>{message.text}</Text>}
        {message.attachment && <MessageAttachmentView attachment={message.attachment} mine={mine} />}
      </View>
      <Row gap={4} style={{ marginTop: 3, alignSelf: mine ? 'flex-end' : 'flex-start' }}>
        <Text style={{ fontFamily: F.body, fontSize: 8.5, color: C.dim }}>{time}</Text>
        {mine && (
          <Text
                      accessibilityLabel={message.readAt ? 'Visualizada' : message.deliveredAt ? 'Entregue' : 'Enviada'}
                      style={{ fontFamily: F.bodyS, fontSize: 10, lineHeight: 11, color: message.readAt ? C.blue : C.dim }}
                    >
            {message.deliveredAt || message.readAt ? '✓✓' : '✓'}
          </Text>
        )}
      </Row>
    </View>
  );
}

function MessageAttachmentView({ attachment, mine }: { attachment: NonNullable<Message['attachment']>; mine: boolean }) {
  const [downloading, setDownloading] = React.useState(false);
  const open = () => {
    void Linking.openURL(attachment.url).catch((error) => {
      toast(error instanceof Error ? error.message : 'Não foi possível abrir o anexo.', 'err');
    });
  };

  const downloadPdf = async () => {
    if (downloading) return;
    setDownloading(true);
    let temporaryUri: string | null = null;
    try {
      if (!FileSystem.cacheDirectory) throw new Error('O armazenamento temporário não está disponível.');
      const safeName = attachment.name.replace(/[<>:"/\\|?*\u0000-\u001F]/g, '_');
      const target = `${FileSystem.cacheDirectory}${Date.now()}-${safeName}`;
      const downloaded = await FileSystem.downloadAsync(attachment.url, target);
      temporaryUri = downloaded.uri;
      if (Platform.OS === 'android') {
        const directory = await FileSystem.StorageAccessFramework.requestDirectoryPermissionsAsync();
        if (directory.granted) {
          const baseName = safeName.replace(/\.pdf$/i, '') || 'documento';
          const destination = await FileSystem.StorageAccessFramework.createFileAsync(directory.directoryUri, baseName, 'application/pdf');
          const base64 = await FileSystem.readAsStringAsync(downloaded.uri, { encoding: FileSystem.EncodingType.Base64 });
          await FileSystem.StorageAccessFramework.writeAsStringAsync(destination, base64, { encoding: FileSystem.EncodingType.Base64 });
          toast('PDF salvo na pasta escolhida.', 'ok');
          return;
        }
      }
      const available = await Sharing.isAvailableAsync();
      if (!available) throw new Error('O compartilhamento de arquivos não está disponível neste dispositivo.');
      await Sharing.shareAsync(downloaded.uri, {
        mimeType: 'application/pdf',
        dialogTitle: 'Salvar ou compartilhar PDF',
        UTI: 'com.adobe.pdf',
      });
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Não foi possível baixar o PDF.', 'err');
    } finally {
      if (temporaryUri) {
        await FileSystem.deleteAsync(temporaryUri, { idempotent: true }).catch((error) => {
          console.warn('Não foi possível remover o arquivo temporário do PDF:', error);
        });
      }
      setDownloading(false);
    }
  };

  if (attachment.kind === 'image') {
    return (
      <Pressable onPress={open} accessibilityLabel={`Abrir imagem ${attachment.name}`} style={{ marginTop: 4 }}>
        <Image source={{ uri: attachment.url }} resizeMode="cover" style={{ width: 220, height: 170, borderRadius: 10, backgroundColor: C.s3 }} />
      </Pressable>
    );
  }
  if (attachment.kind === 'audio') {
    return <AudioAttachmentPlayer attachment={attachment} mine={mine} />;
  }
  if (attachment.kind === 'document' && attachment.mimeType === 'application/pdf') {
    return (
      <View style={{ minWidth: 190, maxWidth: 245, marginTop: 4, padding: 9, borderRadius: 10, backgroundColor: mine ? 'rgba(0,0,0,0.12)' : C.s3 }}>
        <Row gap={8}>
          <Ionicons name="document-text-outline" size={23} color={mine ? '#fff' : C.orange} />
          <View style={{ flex: 1 }}>
            <Text numberOfLines={1} style={{ color: mine ? '#fff' : C.tx, fontFamily: F.bodyS, fontSize: 10.5 }}>{attachment.name}</Text>
            <Text style={{ color: mine ? 'rgba(255,255,255,0.7)' : C.mut, fontFamily: F.body, fontSize: 9, marginTop: 2 }}>{fileSizeLabel(attachment.size)}</Text>
          </View>
        </Row>
        <Row gap={7} style={{ marginTop: 9 }}>
          <Pressable onPress={open} style={{ flex: 1, paddingVertical: 6, borderRadius: 7, alignItems: 'center', backgroundColor: mine ? 'rgba(0,0,0,0.15)' : C.s2 }}>
            <Text style={{ color: mine ? '#fff' : C.tx, fontFamily: F.bodyS, fontSize: 9.5 }}>Abrir PDF</Text>
          </Pressable>
          <Pressable
            onPress={() => { void downloadPdf(); }}
            disabled={downloading}
            style={{ flex: 1, paddingVertical: 6, borderRadius: 7, alignItems: 'center', backgroundColor: mine ? 'rgba(0,0,0,0.15)' : C.s2, opacity: downloading ? 0.6 : 1 }}
          >
            <Text style={{ color: mine ? '#fff' : C.tx, fontFamily: F.bodyS, fontSize: 9.5 }}>{downloading ? 'Baixando...' : 'Baixar PDF'}</Text>
          </Pressable>
        </Row>
      </View>
    );
  }
  if (attachment.kind === 'video') {
    return (
      <Video
        source={{ uri: attachment.url }}
        useNativeControls
        resizeMode={ResizeMode.CONTAIN}
        style={{ width: 230, height: 145, marginTop: 5, borderRadius: 10, backgroundColor: '#000' }}
      />
    );
  }

  return (
    <Pressable
      onPress={open}
      accessibilityLabel={`Abrir documento ${attachment.name}`}
      style={{ minWidth: 170, maxWidth: 230, marginTop: 4, flexDirection: 'row', alignItems: 'center', gap: 8, padding: 9, borderRadius: 10, backgroundColor: mine ? 'rgba(0,0,0,0.12)' : C.s3 }}
    >
      <Ionicons name="document-text-outline" size={21} color={mine ? '#fff' : C.orange} />
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={{ color: mine ? '#fff' : C.tx, fontFamily: F.bodyS, fontSize: 10.5 }}>{attachment.name}</Text>
        <Text style={{ color: mine ? 'rgba(255,255,255,0.7)' : C.mut, fontFamily: F.body, fontSize: 9, marginTop: 2 }}>{fileSizeLabel(attachment.size)} · Toque para abrir</Text>
      </View>
      <Ionicons name="download-outline" size={16} color={mine ? '#fff' : C.mut} />
    </Pressable>
  );
}

function AudioAttachmentPlayer({ attachment, mine }: { attachment: NonNullable<Message['attachment']>; mine: boolean }) {
    const sound = React.useRef<Audio.Sound | null>(null);
    const [playing, setPlaying] = React.useState(false);
    const [position, setPosition] = React.useState(0);
    const [duration, setDuration] = React.useState(0);
    const [loading, setLoading] = React.useState(false);

    const onPlaybackStatusUpdate = (status: AVPlaybackStatus) => {
      if (!status.isLoaded) return;
      setPosition(status.positionMillis);
      setDuration(status.durationMillis ?? 0);
      setPlaying(status.isPlaying);
    };

    const toggle = async () => {
      if (loading) return;
      setLoading(true);
      try {
        if (!sound.current) {
          const created = await Audio.Sound.createAsync(
            { uri: attachment.url },
            { shouldPlay: true },
            onPlaybackStatusUpdate,
          );
          sound.current = created.sound;
          onPlaybackStatusUpdate(created.status);
        } else {
          const status = await sound.current.getStatusAsync();
          if (status.isLoaded && status.didJustFinish) {
            await sound.current.setPositionAsync(0);
            await sound.current.playAsync();
          } else if (status.isLoaded && status.isPlaying) {
            await sound.current.pauseAsync();
          } else {
            await sound.current.playAsync();
          }
        }
      } catch (error) {
        toast(error instanceof Error ? error.message : 'Não foi possível reproduzir o áudio.', 'err');
      } finally {
        setLoading(false);
      }
    };

    React.useEffect(() => () => {
      const current = sound.current;
      sound.current = null;
      if (current) {
        void current.unloadAsync().catch((error) => console.warn('Não foi possível encerrar o áudio:', error));
      }
    }, []);

    const totalSeconds = Math.floor(duration / 1000);
    const currentSeconds = Math.floor(position / 1000);
    const progress = duration > 0 ? Math.min(1, position / duration) : 0;
    const time = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
    const color = mine ? '#fff' : C.tx;

    return (
      <View style={{ width: 220, marginTop: 4, flexDirection: 'row', alignItems: 'center', gap: 9, padding: 8, borderRadius: 10, backgroundColor: mine ? 'rgba(0,0,0,0.12)' : C.s3 }}>
        <Pressable
          onPress={() => { void toggle(); }}
          disabled={loading}
          accessibilityLabel={playing ? 'Pausar áudio' : 'Reproduzir áudio'}
          style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: mine ? 'rgba(0,0,0,0.16)' : C.orange, alignItems: 'center', justifyContent: 'center' }}
        >
          <Ionicons name={playing ? 'pause' : 'play'} size={17} color="#fff" />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={{ color, fontFamily: F.bodyS, fontSize: 9.5 }}>{attachment.name}</Text>
          <View style={{ height: 3, marginTop: 6, borderRadius: 2, backgroundColor: mine ? 'rgba(255,255,255,0.3)' : C.line2, overflow: 'hidden' }}>
            <View style={{ width: `${progress * 100}%`, height: '100%', backgroundColor: mine ? '#fff' : C.orange }} />
          </View>
          <Text style={{ color: mine ? 'rgba(255,255,255,0.75)' : C.mut, fontFamily: F.body, fontSize: 8.5, marginTop: 3 }}>
            {time(currentSeconds)} / {time(totalSeconds)}
          </Text>
        </View>
      </View>
    );
  }
