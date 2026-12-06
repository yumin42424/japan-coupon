// 브라우저에서 사진을 줄인 뒤 올린다. 휴대폰 사진(보통 2~5MB)을 그대로 보내면
// 서버 액션 요청 한도(next.config.ts의 bodySizeLimit, Vercel은 최대 4.5MB)에 걸려 업로드가 실패한다.
// 긴 변 1600px · JPEG 품질 0.82로 바꾸면 한 장이 대개 300~800KB가 된다.
// 줄일 수 없는 파일(브라우저가 못 여는 형식 등)은 그대로 두고, 서버의 형식·용량 검사가 최종 판단한다.

const MAX_EDGE = 1600;
const QUALITY = 0.82;
const SKIP_BELOW_BYTES = 700 * 1024;

export async function shrinkImage(file: File): Promise<File> {
  if (!file.type.startsWith("image/")) return file;
  if (file.size <= SKIP_BELOW_BYTES && (file.type === "image/jpeg" || file.type === "image/webp")) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", QUALITY));
    if (!blob || blob.size >= file.size) return file;
    const name = file.name.replace(/\.[^.]+$/, "") + ".jpg";
    return new File([blob], name, { type: "image/jpeg", lastModified: Date.now() });
  } catch {
    return file;
  }
}

// <input type="file">에서 고른 사진들을 줄인 파일로 바꿔 끼운다. 바꿀 수 없는 브라우저면 원본을 그대로 둔다.
export async function shrinkInputFiles(input: HTMLInputElement): Promise<File[]> {
  const original = [...(input.files ?? [])];
  const shrunk = await Promise.all(original.map(shrinkImage));
  try {
    const dt = new DataTransfer();
    shrunk.forEach((f) => dt.items.add(f));
    input.files = dt.files;
    return shrunk;
  } catch {
    return original;
  }
}
