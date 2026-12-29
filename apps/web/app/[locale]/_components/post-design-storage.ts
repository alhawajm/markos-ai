import type { PostArtwork, PostFont, PostRatio, PostStyle } from "@markos/shared-types";

export type DesktopPostDesign = {
  stage: "ideas" | "style" | "font" | "ratio" | "preview";
  photo?: Blob;
  photos?: File[];
  failedIds?: string[];
  photoName?: string;
  generatedPhoto?: string;
  preview?: Blob;
  attachedId?: string | null;
  template?: string;
  layout?: import("@markos/shared-types").PostLayout;
  page?: number;
  style?: PostStyle;
  font?: PostFont;
  ratio?: PostRatio;
  artwork?: PostArtwork;
};

function designs<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("markos-post-designs", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("designs");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      let transaction: IDBTransaction;
      let request: IDBRequest<T>;
      try {
        transaction = db.transaction("designs", mode);
        request = action(transaction.objectStore("designs"));
      } catch (error) {
        db.close();
        reject(error);
        return;
      }
      transaction.oncomplete = () => {
        db.close();
        resolve(request.result);
      };
      transaction.onabort = () => {
        db.close();
        reject(transaction.error);
      };
    };
  });
}

// Some browsers can display a File, but abort when it is written to IndexedDB
// (including a File previously read from that same database). Store plain bytes.
type ImageBytes = { bytes: ArrayBuffer; type: string; name?: string; lastModified?: number };
type StoredDesign = Omit<DesktopPostDesign, "photo" | "photos" | "preview"> & {
  photo?: ImageBytes | Blob;
  photos?: (ImageBytes | File)[];
  preview?: ImageBytes | Blob;
};

function restoreFile(value: ImageBytes | File): File {
  if (value instanceof File) return value;
  return new File([value.bytes], value.name ?? "photo.jpg", { type: value.type, lastModified: value.lastModified ?? 0 });
}

function restoreImage(value: ImageBytes | Blob): Blob {
  if (value instanceof Blob) return value; // Existing designs remain readable.
  return value.name === undefined ? new Blob([value.bytes], { type: value.type }) : restoreFile(value);
}

// Keep saves and sign-out cleanup in order, even if reading a large photo is slow.
let pendingWrite = Promise.resolve();
function enqueue<T>(write: () => Promise<T>) {
  const result = pendingWrite.then(write);
  pendingWrite = result.then(
    () => undefined,
    () => undefined
  );
  return result;
}

export async function readPostDesign(key: string): Promise<DesktopPostDesign | undefined> {
  await pendingWrite;
  const saved = await designs<StoredDesign | undefined>("readonly", (store) => store.get(key));
  if (!saved) return;
  const { photo, photos, preview, ...fields } = saved;
  const files = photos?.map(restoreFile);
  return {
    ...fields,
    ...(files ? { photos: files } : {}),
    ...(photo ? { photo: photo === photos?.[0] && files?.[0] ? files[0] : restoreImage(photo) } : {}),
    ...(preview ? { preview: restoreImage(preview) } : {})
  };
}

export const savePostDesign = (key: string, design: DesktopPostDesign) =>
  enqueue(async () => {
    // Reuse the first photo when it is also the cover, without persisting it twice.
    const images = new Map<Blob, Promise<ImageBytes>>();
    function encode(image: Blob) {
      const previous = images.get(image);
      if (previous) return previous;
      const bytes = image.arrayBuffer().then((buffer) => ({
        bytes: buffer,
        type: image.type,
        ...(image instanceof File ? { name: image.name, lastModified: image.lastModified } : {})
      }));
      images.set(image, bytes);
      return bytes;
    }
    const { photo, photos, preview, ...fields } = design;
    const value: StoredDesign = {
      ...fields,
      ...(photo ? { photo: await encode(photo) } : {}),
      ...(photos ? { photos: await Promise.all(photos.map(encode)) } : {}),
      ...(preview ? { preview: await encode(preview) } : {})
    };
    return designs("readwrite", (store) => store.put(value, key));
  });

export const clearPostDesigns = (userId: string) =>
  enqueue(() => designs("readwrite", (store) => store.delete(IDBKeyRange.bound(`${userId}:`, `${userId}:\uffff`))));

export function readPostPhoto(photo: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.readAsDataURL(photo);
  });
}

export const postJpeg = (data: string) => new Blob([Uint8Array.from(atob(data), (char) => char.charCodeAt(0))], { type: "image/jpeg" });
