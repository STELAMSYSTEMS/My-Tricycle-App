import { useCallback, useEffect, useState } from 'react';
import { collection, onSnapshot, orderBy, query } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { sendRideMessage } from '../services/chatService';
import type { RideMessage } from '../types/database';

export function useRideMessages(rideId: string | undefined, userId: string | undefined) {
  const [messages, setMessages] = useState<RideMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!rideId) return;
    setLoading(true);

    const q = query(
      collection(db, 'rides', rideId, 'messages'),
      orderBy('created_at', 'asc')
    );

    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<RideMessage, 'id'>),
        }));
        setMessages(list);
        setLoading(false);
      },
      () => {
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, [rideId]);

  const send = useCallback(
    async (body: string) => {
      if (!rideId || !userId || !body.trim()) return;
      setSending(true);
      try {
        await sendRideMessage(rideId, userId, body);
      } finally {
        setSending(false);
      }
    },
    [rideId, userId]
  );

  return { messages, loading, sending, send };
}
