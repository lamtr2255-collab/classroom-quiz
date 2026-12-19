import QRCode from 'qrcode';
import { getPublicAppUrl } from '@/lib/env';
import { isValidJoinCodeFormat, normalizeJoinCode } from './join-code';
import { ClassError } from './types';

const QR_DARK_COLOR = '#13263a';
const QR_LIGHT_COLOR = '#ffffff';
const QR_WIDTH = 220;
const QR_MARGIN = 2;

function resolveBaseUrl(appUrl?: string): string {
  if (appUrl && appUrl.trim().length > 0) {
    return appUrl.trim().replace(/\/+$/, '');
  }
  return getPublicAppUrl();
}

function assertValidJoinCode(rawCode: string): string {
  const normalized = normalizeJoinCode(rawCode);
  if (!isValidJoinCodeFormat(normalized)) {
    throw new ClassError(
      'VALIDATION_ERROR',
      'Mã lớp không đúng định dạng 6 ký tự hợp lệ để tạo liên kết tham gia.',
      400
    );
  }
  return normalized;
}

export function generateClassJoinUrl(joinCode: string, appUrl?: string): string {
  const normalized = assertValidJoinCode(joinCode);
  const baseUrl = resolveBaseUrl(appUrl);
  return `${baseUrl}/student/join?code=${encodeURIComponent(normalized)}`;
}

/**
 * Generates a local SVG QR string (zero external network calls).
 */
export async function generateJoinQrSvg(
  joinCode: string,
  appUrl?: string
): Promise<string> {
  const url = generateClassJoinUrl(joinCode, appUrl);
  return QRCode.toString(url, {
    type: 'svg',
    margin: QR_MARGIN,
    width: QR_WIDTH,
    color: {
      dark: QR_DARK_COLOR,
      light: QR_LIGHT_COLOR,
    },
  });
}

/**
 * Generates a local PNG data URL (`data:image/png;base64,...`) suitable for `<img src={...} />`,
 * avoiding `dangerouslySetInnerHTML` completely.
 */
export async function generateJoinQrDataUrl(
  joinCode: string,
  appUrl?: string
): Promise<string> {
  const url = generateClassJoinUrl(joinCode, appUrl);
  return QRCode.toDataURL(url, {
    margin: QR_MARGIN,
    width: QR_WIDTH,
    errorCorrectionLevel: 'M',
    color: {
      dark: QR_DARK_COLOR,
      light: QR_LIGHT_COLOR,
    },
  });
}
