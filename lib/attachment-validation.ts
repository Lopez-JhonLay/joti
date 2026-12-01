export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export function validateImage(size: number, mime: string) {
  if (!Number.isSafeInteger(size) || size < 1 || size > MAX_IMAGE_BYTES)
    throw new Error('Choose an image up to 5 MB.');
  if (!(IMAGE_TYPES as readonly string[]).includes(mime))
    throw new Error('Choose a JPEG, PNG, or WebP image.');
}
export function matchesImageSignature(bytes: Uint8Array, mime: string) {
  if (mime === 'image/jpeg')
    return bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  if (mime === 'image/png')
    return [137, 80, 78, 71, 13, 10, 26, 10].every((v, i) => bytes[i] === v);
  if (mime === 'image/webp')
    return (
      String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' &&
      String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP'
    );
  return false;
}
