import * as DocumentPicker from "expo-document-picker";
import { Directory, File, Paths } from "expo-file-system";
import { sessionController } from "../auth/transport";
import { LocalAppError } from "../errors";
import { newRequestId } from "../request-id";

function folder(scope: string) {
  return new Directory(Paths.document, "post-designs", encodeURIComponent(scope));
}

export function postDesignFile(scope: string, filename: string) {
  if (!/^[\da-f-]{36}\.(?:jpg|png|webp)$/i.test(filename)) throw new Error("Invalid post draft file");
  return new File(folder(scope), filename);
}

export async function pickPostPhotos(scope: string, epoch: number, remaining: number) {
  const result = await DocumentPicker.getDocumentAsync({ multiple: true, type: ["image/jpeg", "image/png", "image/webp"], copyToCacheDirectory: true });
  sessionController.assertEpoch(epoch);
  if (!result.assets?.length) return [];
  if (result.assets.length > remaining) throw new LocalAppError("Choose up to five photos at a time. / اختر حتى خمس صور في المرة الواحدة.");
  const entries = result.assets.map((selected) => {
    const source = new File(selected.uri);
    const extension = selected.name.split(".").at(-1)?.toLowerCase();
    if (!source.size || source.size > 8_000_000 || !extension || !["jpg", "jpeg", "png", "webp"].includes(extension))
      throw new LocalAppError("Choose a JPEG, PNG, or WebP under 8 MB. / اختر صورة JPEG أو PNG أو WebP أصغر من ٨ ميغابايت.");
    return { source, filename: `${newRequestId()}.${extension === "jpeg" ? "jpg" : extension}` };
  });
  folder(scope).create({ intermediates: true, idempotent: true });
  try {
    for (const { source, filename } of entries) source.copy(postDesignFile(scope, filename));
    return entries.map((entry) => entry.filename);
  } catch (error) {
    for (const { filename } of entries) removePostFile(scope, filename);
    throw error;
  }
}

export function savePostJpeg(scope: string, data: string) {
  folder(scope).create({ intermediates: true, idempotent: true });
  const filename = `${newRequestId()}.jpg`;
  const file = postDesignFile(scope, filename);
  file.create();
  file.write(data, { encoding: "base64" });
  return filename;
}

export function removePostFile(scope: string, filename?: string) {
  if (!filename) return;
  const file = postDesignFile(scope, filename);
  if (file.exists) file.delete();
}
