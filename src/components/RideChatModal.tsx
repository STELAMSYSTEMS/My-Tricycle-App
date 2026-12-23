import React, { useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRideMessages } from '../hooks/useRideMessages';
import { COLORS, RADII, SPACING } from '../lib/theme';

interface RideChatModalProps {
  visible: boolean;
  rideId: string;
  currentUserId: string;
  counterpartName: string;
  onClose: () => void;
}

export function RideChatModal({
  visible,
  rideId,
  currentUserId,
  counterpartName,
  onClose,
}: RideChatModalProps) {
  const { messages, sending, send } = useRideMessages(visible ? rideId : undefined, currentUserId);
  const [draft, setDraft] = useState('');

  const handleSend = async () => {
    const text = draft.trim();
    if (!text) return;
    setDraft('');
    try {
      await send(text);
    } catch {
      setDraft(text);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title}>Chat with {counterpartName}</Text>
          <Pressable onPress={onClose}>
            <Text style={styles.closeText}>Done</Text>
          </Pressable>
        </View>

        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <FlatList
            data={messages}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.list}
            ListEmptyComponent={
              <Text style={styles.empty}>
                No messages yet. Say hi or share landmark directions!
              </Text>
            }
            renderItem={({ item }) => {
              const mine = item.sender_id === currentUserId;
              return (
                <View style={[styles.bubble, mine ? styles.myBubble : styles.theirBubble]}>
                  <Text style={[styles.body, mine ? styles.myText : styles.theirText]}>
                    {item.body}
                  </Text>
                  <Text style={[styles.time, mine ? styles.myTime : styles.theirTime]}>
                    {new Date(item.created_at).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </Text>
                </View>
              );
            }}
          />

          <View style={styles.composer}>
            <TextInput
              value={draft}
              onChangeText={setDraft}
              placeholder="Type a message..."
              placeholderTextColor={COLORS.textMuted}
              style={styles.input}
              onSubmitEditing={handleSend}
              returnKeyType="send"
            />
            <Pressable
              style={[styles.sendBtn, (!draft.trim() || sending) && styles.sendBtnDisabled]}
              onPress={handleSend}
              disabled={!draft.trim() || sending}
            >
              <Text style={styles.sendText}>Send</Text>
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: SPACING.lg,
    backgroundColor: COLORS.white,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  title: { fontSize: 17, fontWeight: '700', color: COLORS.text },
  closeText: { color: COLORS.primary, fontWeight: '700', fontSize: 15 },
  list: { padding: SPACING.lg, gap: SPACING.sm },
  empty: {
    textAlign: 'center',
    color: COLORS.textMuted,
    marginTop: SPACING.xxl,
    fontSize: 14,
  },
  bubble: {
    maxWidth: '80%',
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: RADII.lg,
  },
  myBubble: {
    alignSelf: 'flex-end',
    backgroundColor: COLORS.primary,
  },
  theirBubble: {
    alignSelf: 'flex-start',
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  body: { fontSize: 14, lineHeight: 20 },
  myText: { color: COLORS.white },
  theirText: { color: COLORS.text },
  time: { fontSize: 10, marginTop: 4 },
  myTime: { color: COLORS.primaryLight, alignSelf: 'flex-end' },
  theirTime: { color: COLORS.textMuted, alignSelf: 'flex-start' },
  composer: {
    flexDirection: 'row',
    padding: SPACING.md,
    gap: SPACING.sm,
    backgroundColor: COLORS.white,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  input: {
    flex: 1,
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: RADII.full,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    fontSize: 14,
    color: COLORS.text,
  },
  sendBtn: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: SPACING.lg,
    borderRadius: RADII.full,
    justifyContent: 'center',
  },
  sendBtnDisabled: { opacity: 0.5 },
  sendText: { color: COLORS.white, fontWeight: '700' },
});
