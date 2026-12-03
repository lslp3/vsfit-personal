import React from 'react';
import {
  Image, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView,
  StyleSheet, Text, TextInput, View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system';
import { Audio, AVPlaybackStatus, ResizeMode, Video } from 'expo-av';
import * as ImagePicker from 'expo-image-picker';
import * as Sharing from 'expo-sharing';
import { Avatar } from '../components/ui';
import { useApp } from '../state/appStore';
import { Message, PendingMessageAttachment, Student } from '../domain/types';
import { F } from '../theme';
import { toast } from '../state/uiStore';
import { usePresence } from '../state/presenceStore';

const MAX_ATTACHMENT_SIZE = 25 * 1024 * 1024;
const MAX_ATTACHMENT_LABEL = '25 MB';

const P = {
  bg: '#0A0B0E', surface: '#141519', surface2: '#1C1D22', border: '#2A2B30',
  red: '#E8112D', white: '#FFFFFF', muted: '#8E8E93', light: '#D1D5DB',
  green: '#22C55E', blue: '#3B82F6', dim: '#6B7280',
};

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

export default function ChatRoom() {
  const nav = useNavigation<any>();
  const route = useRoute<any>();
  const insets = useSafeAreaInsets();
  const params = (route.params as {
    studentId?: string;
    studentIds?: string[];
    targetUserId?: string;
  } | undefined) ?? {};
  const { role, coach, coachAvatarUri, students, messages, activeStudentId, sendMessage, syncThread, markMessagesRead } = useApp();

  const [selectedId, setSelectedId] = React.useState<string | null>(params.studentId ?? null);
  const [text, setText] = React.useState('');
  const [sending, setSending] = React.useState(false);
  const [uploadingAttachment, setUploadingAttachment] = React.useState(false);
  const [recording, setRecording] = React.useState(false);
  const recordingRef = React.useRef<Audio.Recording | null>(null);

  React.useEffect(() => {
    if (role === 'student' && activeStudentId) setSelectedId(activeStudentId);
  }, [activeStudentId, role]);

  const student = students.find((item) => item.id === selectedId);
  const thread = messages
    .filter((message) => message.studentId === selectedId)
    .sort((a, b) => a.ts - b.ts);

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
        toast('Permita o acesso às fotos para anexar uma foto de execução.', 'err');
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

  const goBack = () => {
    if (params.studentIds?.length && nav.canGoBack()) nav.goBack();
    else if (nav.canGoBack()) nav.goBack();
    else nav.navigate('Messages');
  };

  if (!student) {
    return (
      <View style={[cr.root, { paddingTop: insets.top + 16 }]}>
        <Pressable onPress={goBack} accessibilityRole="button" style={cr.backButton}>
          <Ionicons name="arrow-back" size={21} color={P.white} />
        </Pressable>
        <Text style={cr.missingLabel}>Conversa indisponível.</Text>
      </View>
    );
  }

  const avatarUri = role === 'coach' ? student.avatarUrl : (coach.brandLogoUrl ?? coach.avatarUrl ?? coachAvatarUri);

  return (
    <KeyboardAvoidingView style={cr.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Conversation
        student={student}
        messages={thread}
        role={role}
        coachName={coach.brandName || coach.name}
        avatarUri={avatarUri}
        text={text}
        setText={setText}
        sending={sending}
        onBack={goBack}
        onSubmit={() => { void submit(); }}
        onChooseMedia={() => { void chooseMedia(); }}
        onChooseDocument={() => { void chooseDocument(); }}
        onToggleRecording={() => { void toggleRecording(); }}
        recording={recording}
        uploadingAttachment={uploadingAttachment}
        topInset={insets.top}
      />
    </KeyboardAvoidingView>
  );
}

export function Conversation({
  student, messages, role, coachName, avatarUri, text, setText, sending, onBack, onSubmit,
  onChooseMedia, onChooseDocument, onToggleRecording, recording, uploadingAttachment, topInset,
}: {
  student: Student;
  messages: Message[];
  role: 'coach' | 'student';
  coachName: string;
  avatarUri?: string | null;
  topInset: number;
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
    <View style={[cr.chatBody, { paddingTop: topInset + 12 }]}>
      <View style={cr.chatHeader}>
        <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel="Voltar às conversas" style={cr.backButton}>
          <Ionicons name="arrow-back" size={21} color={P.white} />
        </Pressable>
        {avatarUri ? (
          <Image key={avatarUri} source={{ uri: avatarUri }} style={cr.chatAvatarImage} />
        ) : (
          <Avatar name={title} id={student.id} size={36} />
        )}
        <View style={cr.chatHeaderInfo}>
          <Text style={cr.chatTitle} numberOfLines={1}>{title}</Text>
          <View style={cr.presenceRow}>
            <View style={[
              cr.presenceDotSmall,
              !presenceConnected ? cr.dotUnknown : peerOnline ? cr.dotOnline : cr.dotOffline,
            ]} />
            <Text style={cr.presenceLabel}>
              {presenceConnected ? peerOnline ? 'Online agora' : 'Offline' : 'Status indisponível'}
            </Text>
          </View>
        </View>
      </View>

      <ScrollView
        ref={messageList}
        style={cr.bubbleScroll}
        contentContainerStyle={cr.bubbleList}
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={() => messageList.current?.scrollToEnd({ animated: true })}
      >
        {messages.length ? messages.map((message) => (
          <MessageBubble key={message.id} message={message} mine={message.senderRole === role} />
        )) : (
          <View style={cr.chatEmpty}>
            <Ionicons name="chatbubble-ellipses-outline" size={28} color={P.muted} />
            <Text style={cr.chatEmptyLabel}>Comece a conversa</Text>
            <Text style={cr.chatEmptyBody}>Envie uma mensagem para iniciar o acompanhamento.</Text>
          </View>
        )}
      </ScrollView>

      <View style={cr.composer}>
        <Pressable
          onPress={onChooseMedia}
          disabled={uploadingAttachment || recording}
          accessibilityRole="button"
          accessibilityLabel="Anexar foto de execução"
          style={[cr.attachButton, (uploadingAttachment || recording) && cr.disabled]}
        >
          <Ionicons name="attach-outline" size={21} color={P.muted} />
        </Pressable>
        <Pressable
          onPress={onChooseDocument}
          disabled={uploadingAttachment || recording}
          accessibilityRole="button"
          accessibilityLabel="Anexar documento"
          style={[cr.attachButton, (uploadingAttachment || recording) && cr.disabled]}
        >
          <Ionicons name="document-attach-outline" size={19} color={P.muted} />
        </Pressable>
        <Pressable
          onPress={onToggleRecording}
          disabled={uploadingAttachment}
          accessibilityRole="button"
          accessibilityLabel={recording ? 'Parar gravação de áudio' : 'Gravar áudio'}
          style={[cr.attachButton, uploadingAttachment && cr.disabled]}
        >
          <Ionicons name={recording ? 'stop-circle' : 'mic-outline'} size={20} color={recording ? P.red : P.muted} />
        </Pressable>
        <TextInput
          value={text}
          onChangeText={setText}
          editable={!uploadingAttachment && !recording}
          multiline
          placeholder="Digite sua mensagem..."
          placeholderTextColor={P.dim}
          style={cr.input}
          onSubmitEditing={onSubmit}
        />
        <Pressable
          onPress={onSubmit}
          disabled={!text.trim() || sending || uploadingAttachment || recording}
          accessibilityRole="button"
          accessibilityLabel="Enviar mensagem"
          style={[cr.sendButton, (!text.trim() || sending || uploadingAttachment || recording) && cr.disabled]}
        >
          <Ionicons name="send" size={16} color={P.white} />
        </Pressable>
      </View>
      {(sending || uploadingAttachment || recording) && (
        <Text style={[cr.statusText, recording && cr.statusRecording]}>
          {recording ? 'Gravando áudio · toque no botão vermelho para parar' : uploadingAttachment ? 'Enviando anexo...' : 'Enviando mensagem...'}
        </Text>
      )}
    </View>
  );
}

function MessageBubble({ message, mine }: { message: Message; mine: boolean }) {
  const time = new Date(message.ts).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const read = !!message.readAt;
  const delivered = !!message.deliveredAt || read;
  return (
    <View style={[cr.bubbleWrap, mine ? cr.bubbleMineWrap : cr.bubbleTheirWrap]}>
      <View style={[cr.bubble, mine ? cr.bubbleMine : cr.bubbleTheirs]}>
        {!!message.text && <Text style={[cr.bubbleText, mine && cr.bubbleTextMine]}>{message.text}</Text>}
        {message.attachment && <MessageAttachmentView attachment={message.attachment} mine={mine} />}
      </View>
      <View style={[cr.metaRow, mine && cr.metaRowMine]}>
        <Text style={cr.metaTime}>{time}</Text>
        {mine && (
          <Text
            accessibilityLabel={read ? 'Lida' : delivered ? 'Entregue' : 'Enviada'}
            style={[cr.metaCheck, read && cr.metaCheckRead]}
          >
            {delivered ? '✓✓' : '✓'}
          </Text>
        )}
      </View>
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
      const safeName = attachment.name.replace(/[<>:"\/\\|?*\u0000-\u001F]/g, '_');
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
      <Pressable onPress={open} accessibilityRole="button" accessibilityLabel={`Abrir imagem ${attachment.name}`} style={cr.attachmentImageWrap}>
        <Image source={{ uri: attachment.url }} resizeMode="cover" style={cr.attachmentImage} />
      </Pressable>
    );
  }
  if (attachment.kind === 'audio') {
    return <AudioAttachmentPlayer attachment={attachment} mine={mine} />;
  }
  if (attachment.kind === 'document' && attachment.mimeType === 'application/pdf') {
    return (
      <View style={[cr.fileCard, mine && cr.fileCardMine]}>
        <View style={cr.fileRow}>
          <Ionicons name="document-text-outline" size={23} color={mine ? P.white : P.red} />
          <View style={cr.fileInfo}>
            <Text numberOfLines={1} style={[cr.fileName, mine && cr.fileNameMine]}>{attachment.name}</Text>
            <Text style={[cr.fileSize, mine && cr.fileSizeMine]}>{fileSizeLabel(attachment.size)}</Text>
          </View>
        </View>
        <View style={cr.fileActions}>
          <Pressable onPress={open} accessibilityRole="button" style={[cr.fileAction, mine && cr.fileActionMine]}>
            <Text style={[cr.fileActionLabel, mine && cr.fileActionLabelMine]}>Abrir PDF</Text>
          </Pressable>
          <Pressable
            onPress={() => { void downloadPdf(); }}
            disabled={downloading}
            accessibilityRole="button"
            style={[cr.fileAction, mine && cr.fileActionMine, downloading && cr.disabled]}
          >
            <Text style={[cr.fileActionLabel, mine && cr.fileActionLabelMine]}>
              {downloading ? 'Baixando...' : 'Baixar PDF'}
            </Text>
          </Pressable>
        </View>
      </View>
    );
  }
  if (attachment.kind === 'video') {
    return (
      <Video
        source={{ uri: attachment.url }}
        useNativeControls
        resizeMode={ResizeMode.CONTAIN}
        style={cr.attachmentVideo}
      />
    );
  }

  return (
    <Pressable
      onPress={open}
      accessibilityRole="button"
      accessibilityLabel={`Abrir documento ${attachment.name}`}
      style={[cr.fileCard, cr.fileCardCompact, mine && cr.fileCardMine]}
    >
      <Ionicons name="document-text-outline" size={21} color={mine ? P.white : P.red} />
      <View style={cr.fileInfo}>
        <Text numberOfLines={1} style={[cr.fileName, mine && cr.fileNameMine]}>{attachment.name}</Text>
        <Text style={[cr.fileSize, mine && cr.fileSizeMine]}>{fileSizeLabel(attachment.size)} · Toque para abrir</Text>
      </View>
      <Ionicons name="download-outline" size={16} color={mine ? P.white : P.muted} />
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

  return (
    <View style={[cr.audioCard, mine && cr.audioCardMine]}>
      <Pressable
        onPress={() => { void toggle(); }}
        disabled={loading}
        accessibilityRole="button"
        accessibilityLabel={playing ? 'Pausar áudio' : 'Reproduzir áudio'}
        style={[cr.audioButton, !mine && cr.audioButtonTheirs, loading && cr.disabled]}
      >
        <Ionicons name={playing ? 'pause' : 'play'} size={17} color={P.white} />
      </Pressable>
      <View style={cr.audioInfo}>
        <Text numberOfLines={1} style={[cr.audioName, mine && cr.fileNameMine]}>{attachment.name}</Text>
        <View style={[cr.audioTrack, mine && cr.audioTrackMine]}>
          <View style={[cr.audioProgress, { width: `${progress * 100}%` }, mine && cr.audioProgressMine]} />
        </View>
        <Text style={[cr.audioTime, mine && cr.fileSizeMine]}>
          {time(currentSeconds)} / {time(totalSeconds)}
        </Text>
      </View>
    </View>
  );
}

const cr = StyleSheet.create({
  root: { flex: 1, backgroundColor: P.bg },
  missingLabel: { color: P.white, fontFamily: F.body, fontSize: 14, margin: 20 },
  chatBody: { flex: 1, minHeight: 0, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12 },
  chatHeader: {
    flexDirection: 'row', alignItems: 'center', gap: 9,
    paddingBottom: 11, borderBottomWidth: 1, borderBottomColor: P.border,
  },
  backButton: { padding: 4 },
  chatAvatarImage: { width: 36, height: 36, borderRadius: 18, backgroundColor: P.surface2 },
  chatHeaderInfo: { flex: 1, minWidth: 0 },
  chatTitle: { color: P.white, fontFamily: F.bodyB, fontSize: 14, fontWeight: '700' },
  presenceRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 3 },
  presenceDotSmall: { width: 6, height: 6, borderRadius: 3 },
  dotOnline: { backgroundColor: P.green },
  dotOffline: { backgroundColor: P.dim },
  dotUnknown: { backgroundColor: P.red },
  presenceLabel: { color: P.muted, fontFamily: F.body, fontSize: 9.5 },
  bubbleScroll: { flex: 1, minHeight: 0 },
  bubbleList: { flexGrow: 1, gap: 10, paddingVertical: 14 },
  bubbleWrap: { maxWidth: '86%' },
  bubbleMineWrap: { alignSelf: 'flex-end' },
  bubbleTheirWrap: { alignSelf: 'flex-start' },
  bubble: { paddingHorizontal: 13, paddingVertical: 10, borderRadius: 16, borderWidth: 1 },
  bubbleMine: { backgroundColor: P.red, borderColor: P.red, borderBottomRightRadius: 4 },
  bubbleTheirs: { backgroundColor: P.surface, borderColor: P.border, borderBottomLeftRadius: 4 },
  bubbleText: { color: P.white, fontFamily: F.body, fontSize: 13, lineHeight: 19 },
  bubbleTextMine: { color: P.white },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  metaRowMine: { justifyContent: 'flex-end' },
  metaTime: { color: P.muted, fontFamily: F.body, fontSize: 9 },
  metaCheck: { color: P.muted, fontFamily: F.bodyB, fontSize: 11 },
  metaCheckRead: { color: P.blue },
  chatEmpty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8 },
  chatEmptyLabel: { color: P.white, fontFamily: F.bodyB, fontSize: 14 },
  chatEmptyBody: { color: P.muted, fontFamily: F.body, fontSize: 12, textAlign: 'center' },
  composer: {
    flexDirection: 'row', alignItems: 'flex-end', gap: 6,
    paddingTop: 10, borderTopWidth: 1, borderTopColor: P.border,
  },
  attachButton: { width: 30, height: 38, alignItems: 'center', justifyContent: 'center' },
  input: {
    flex: 1, maxHeight: 100, minHeight: 38, borderRadius: 19,
    backgroundColor: P.surface, borderWidth: 1, borderColor: P.border,
    paddingHorizontal: 14, paddingVertical: 9,
    color: P.white, fontFamily: F.body, fontSize: 13, textAlignVertical: 'center',
  },
  sendButton: {
    width: 38, height: 38, borderRadius: 19, backgroundColor: P.red,
    alignItems: 'center', justifyContent: 'center',
  },
  statusText: { color: P.muted, fontFamily: F.body, fontSize: 10, textAlign: 'center', marginTop: 5 },
  statusRecording: { color: P.red },
  disabled: { opacity: 0.4 },
  attachmentImageWrap: { marginTop: 5 },
  attachmentImage: { width: 220, height: 170, borderRadius: 10, backgroundColor: P.surface2 },
  attachmentVideo: { width: 230, height: 145, marginTop: 5, borderRadius: 10, backgroundColor: '#000000' },
  fileCard: { minWidth: 190, maxWidth: 245, marginTop: 5, padding: 10, borderRadius: 12, backgroundColor: P.surface2 },
  fileCardMine: { backgroundColor: 'rgba(10,11,14,0.22)' },
  fileCardCompact: { minWidth: 170, maxWidth: 230, flexDirection: 'row', alignItems: 'center', gap: 8 },
  fileRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  fileInfo: { flex: 1, minWidth: 0 },
  fileName: { color: P.white, fontFamily: F.bodyS, fontSize: 10.5 },
  fileNameMine: { color: P.white },
  fileSize: { color: P.muted, fontFamily: F.body, fontSize: 9, marginTop: 2 },
  fileSizeMine: { color: P.light },
  fileActions: { flexDirection: 'row', gap: 7, marginTop: 10 },
  fileAction: { flex: 1, paddingVertical: 7, borderRadius: 7, alignItems: 'center', backgroundColor: P.surface },
  fileActionMine: { backgroundColor: 'rgba(10,11,14,0.2)' },
  fileActionLabel: { color: P.white, fontFamily: F.bodyS, fontSize: 9.5 },
  fileActionLabelMine: { color: P.white },
  audioCard: {
    width: 220, marginTop: 5, flexDirection: 'row', alignItems: 'center', gap: 9,
    padding: 8, borderRadius: 12, backgroundColor: P.surface2,
  },
  audioCardMine: { backgroundColor: 'rgba(10,11,14,0.22)' },
  audioButton: {
    width: 34, height: 34, borderRadius: 17, backgroundColor: P.red,
    alignItems: 'center', justifyContent: 'center',
  },
  audioButtonTheirs: { backgroundColor: P.red },
  audioInfo: { flex: 1, minWidth: 0 },
  audioName: { color: P.white, fontFamily: F.bodyS, fontSize: 9.5 },
  audioTrack: { height: 3, marginTop: 6, borderRadius: 2, backgroundColor: P.border, overflow: 'hidden' },
  audioTrackMine: { backgroundColor: 'rgba(255,255,255,0.3)' },
  audioProgress: { height: '100%', backgroundColor: P.red },
  audioProgressMine: { backgroundColor: P.white },
  audioTime: { color: P.muted, fontFamily: F.body, fontSize: 8.5, marginTop: 3 },
});
