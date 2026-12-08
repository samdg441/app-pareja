import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import { readAsStringAsync } from 'expo-file-system/legacy';
import { decode, encode } from 'fast-png';

const GRID = 32;
const CELL = 8;

function quantize(value) {
  return Math.min(255, Math.round(value / 64) * 64);
}

function bytesToBase64(bytes) {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToBytes(value) {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function isImageAvatar(value) {
  return (
    typeof value === 'string' &&
    (value.startsWith('data:image') ||
      value.startsWith('http://') ||
      value.startsWith('https://'))
  );
}

export async function makePhotoAvatar(uri) {
  const photo = await manipulateAsync(uri, [{ resize: { width: 480 } }], {
    compress: 0.65,
    format: SaveFormat.JPEG,
  });
  const base64 = await readAsStringAsync(photo.uri, { encoding: 'base64' });
  return `data:image/jpeg;base64,${base64}`;
}

export async function makePixelAvatar(uri) {
  const small = await manipulateAsync(uri, [{ resize: { width: GRID } }], {
    compress: 1,
    format: SaveFormat.PNG,
  });
  const base64 = await readAsStringAsync(small.uri, { encoding: 'base64' });
  const decoded = decode(base64ToBytes(base64));
  const { width, height, data, channels } = decoded;
  const outW = width * CELL;
  const outH = height * CELL;
  const out = new Uint8Array(outW * outH * 4);

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = (y * width + x) * channels;
      const red = quantize(data[index]);
      const green = quantize(data[index + 1] ?? data[index]);
      const blue = quantize(data[index + 2] ?? data[index]);
      const alpha = channels === 4 ? data[index + 3] : 255;
      for (let dy = 0; dy < CELL; dy += 1) {
        for (let dx = 0; dx < CELL; dx += 1) {
          const outIndex = ((y * CELL + dy) * outW + (x * CELL + dx)) * 4;
          out[outIndex] = red;
          out[outIndex + 1] = green;
          out[outIndex + 2] = blue;
          out[outIndex + 3] = alpha;
        }
      }
    }
  }

  const png = encode({ width: outW, height: outH, data: out, channels: 4 });
  return `data:image/png;base64,${bytesToBase64(png)}`;
}
