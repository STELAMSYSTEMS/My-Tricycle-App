import {
  addDoc,
  collection,
  getDocs,
  orderBy,
  query,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import type { RideMessage } from '../types/database';

export async function getRideMessages(rideId: string): Promise<RideMessage[]> {
  const q = query(
    collection(db, 'rides', rideId, 'messages'),
    orderBy('created_at', 'asc')
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<RideMessage, 'id'>),
  }));
}

export async function sendRideMessage(
  rideId: string,
  senderId: string,
  body: string
): Promise<RideMessage> {
  const trimmed = body.trim();
  if (!trimmed) {
    throw new Error('Message cannot be empty');
  }

  const now = new Date().toISOString();
  const payload = {
    ride_id: rideId,
    sender_id: senderId,
    body: trimmed,
    created_at: now,
  };

  const docRef = await addDoc(collection(db, 'rides', rideId, 'messages'), payload);
  return { id: docRef.id, ...payload };
}
