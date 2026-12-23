export const SECURE_STORE_CHUNK_SIZE = 1800;

export interface KeyValueStore {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

/**
 * Pure chunking wrapper around any async key-value store (e.g., expo-secure-store)
 * so large auth payloads never exceed the 2,048-byte SecureStore limit.
 */
export function createChunkedStore(
  backend: KeyValueStore,
  chunkSize: number = SECURE_STORE_CHUNK_SIZE
): KeyValueStore {
  const countKey = (key: string) => `${key}__chunks`;
  const partKey = (key: string, idx: number) => `${key}__part_${idx}`;

  return {
    async getItem(key: string): Promise<string | null> {
      const countRaw = await backend.getItem(countKey(key));
      if (!countRaw) {
        return backend.getItem(key);
      }

      const count = Number.parseInt(countRaw, 10);
      if (!Number.isFinite(count) || count <= 0) {
        return null;
      }

      const parts: string[] = [];
      for (let i = 0; i < count; i += 1) {
        const part = await backend.getItem(partKey(key, i));
        if (part === null) {
          return null;
        }
        parts.push(part);
      }
      return parts.join('');
    },

    async setItem(key: string, value: string): Promise<void> {
      await this.removeItem(key);

      if (value.length <= chunkSize) {
        await backend.setItem(key, value);
        return;
      }

      const chunks: string[] = [];
      for (let offset = 0; offset < value.length; offset += chunkSize) {
        chunks.push(value.slice(offset, offset + chunkSize));
      }

      await Promise.all(
        chunks.map((chunk, idx) => backend.setItem(partKey(key, idx), chunk))
      );
      await backend.setItem(countKey(key), String(chunks.length));
    },

    async removeItem(key: string): Promise<void> {
      const countRaw = await backend.getItem(countKey(key));
      if (countRaw) {
        const count = Number.parseInt(countRaw, 10);
        if (Number.isFinite(count) && count > 0) {
          await Promise.all(
            Array.from({ length: count }, (_, idx) => backend.removeItem(partKey(key, idx)))
          );
        }
        await backend.removeItem(countKey(key));
      }
      await backend.removeItem(key);
    },
  };
}
