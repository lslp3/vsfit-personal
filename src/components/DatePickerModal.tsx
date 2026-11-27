import React from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import RNDateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { F } from '../theme';

interface DatePickerModalProps {
  visible: boolean;
  value: Date;
  onChange: (date: Date) => void;
  onClose: () => void;
  minimumDate?: Date;
  title?: string;
}

/** Calendario nativo: dialog no Android e painel com roleta no iOS/Web. */
export default function DatePickerModal({
  visible, value, onChange, onClose, minimumDate, title = 'Selecione a data',
}: DatePickerModalProps) {
  const [draft, setDraft] = React.useState(value);

  React.useEffect(() => {
    if (visible) setDraft(value);
  }, [visible, value.getTime()]);

  if (Platform.OS === 'android') {
    return visible ? (
      <RNDateTimePicker
        mode="date"
        display="default"
        value={value}
        minimumDate={minimumDate}
        onChange={(_event: DateTimePickerEvent, date?: Date) => {
          onClose();
          if (date) onChange(date);
        }}
      />
    ) : null;
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={dp.backdrop} onPress={onClose}>
        <Pressable style={dp.card} onPress={() => {}} accessibilityRole="alert">
          <View style={dp.header}>
            <Text style={dp.title}>{title}</Text>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Fechar calendário" hitSlop={8} style={dp.close}>
              <Text style={dp.closeText}>✕</Text>
            </Pressable>
          </View>

          <RNDateTimePicker
            mode="date"
            display="spinner"
            value={draft}
            minimumDate={minimumDate}
            themeVariant="dark"
            textColor="#FFFFFF"
            accentColor="#E8112D"
            onChange={(_event: DateTimePickerEvent, date?: Date) => {
              if (date) setDraft(date);
            }}
          />

          <Pressable
            onPress={() => { onChange(draft); onClose(); }}
            accessibilityRole="button"
            style={({ pressed }) => [dp.confirm, pressed && dp.pressed]}
          >
            <Text style={dp.confirmLabel}>Confirmar</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const dp = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.68)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: '#1C1D22',
    borderWidth: 1,
    borderColor: '#2A2B30',
    borderRadius: 16,
    padding: 16,
  },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  title: { color: '#FFFFFF', fontFamily: F.bodyB, fontSize: 16 },
  close: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
  closeText: { color: '#8E8E93', fontFamily: F.body, fontSize: 16 },
  confirm: {
    minHeight: 44, borderRadius: 8, backgroundColor: '#E8112D',
    alignItems: 'center', justifyContent: 'center', marginTop: 12,
  },
  confirmLabel: { color: '#FFFFFF', fontFamily: F.bodyS, fontSize: 14 },
  pressed: { opacity: 0.8 },
});
