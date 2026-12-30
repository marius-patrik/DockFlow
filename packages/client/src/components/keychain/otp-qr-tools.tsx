import { Camera, QrCode } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/toast';
import {
  decodeQrFromImageFile,
  otpQrDataUrl,
  parseOtpInput,
  startQrCameraScan,
} from '@/lib/keychain-otp';
import type { OtpSecretConfig } from '@/lib/keychain-types';

/**
 * QR enrolment helpers for the editor: render this item's otpauth URI as
 * a QR code (export to another authenticator), scan a QR from an uploaded
 * image, or scan with the camera.
 */
export function OtpQrTools({
  config,
  onScanned,
}: {
  config: OtpSecretConfig;
  onScanned: (config: OtpSecretConfig) => void;
}) {
  const { t } = useTranslation();
  const [qrUrl, setQrUrl] = useState<string | null>(null);
  const [cameraOn, setCameraOn] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const stopRef = useRef<(() => void) | null>(null);

  useEffect(
    () => () => {
      stopRef.current?.();
    },
    [],
  );

  const applyScannedText = (text: string | null) => {
    const parsed = text ? parseOtpInput(text) : null;
    if (parsed) {
      onScanned(parsed);
      toast.add({ title: t('keychain.otp.scanned', { defaultValue: 'OTP QR code scanned' }) });
    } else {
      toast.add({
        title: t('keychain.otp.scanFailed', {
          defaultValue: 'No otpauth QR code found in that image',
        }),
      });
    }
  };

  const toggleCamera = async () => {
    if (cameraOn) {
      stopRef.current?.();
      stopRef.current = null;
      setCameraOn(false);
      return;
    }
    setCameraOn(true);
    // Wait for the <video> to mount before attaching the stream.
    requestAnimationFrame(() => {
      if (!videoRef.current) return;
      startQrCameraScan(videoRef.current, (text) => {
        setCameraOn(false);
        stopRef.current = null;
        applyScannedText(text);
      })
        .then((stop) => {
          stopRef.current = stop;
        })
        .catch(() => {
          setCameraOn(false);
          toast.add({
            title: t('keychain.otp.cameraUnavailable', {
              defaultValue: 'Camera unavailable or permission denied',
            }),
          });
        });
    });
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-1.5">
        <Button
          size="sm"
          variant="outline"
          className="h-7 text-xs"
          disabled={!config.secret}
          onClick={() => {
            if (qrUrl) setQrUrl(null);
            else
              void otpQrDataUrl(config)
                .then(setQrUrl)
                .catch(() =>
                  toast.add({
                    title: t('keychain.otp.qrFailed', { defaultValue: 'Could not render QR code' }),
                  }),
                );
          }}
        >
          <QrCode className="size-3.5" />
          {t('keychain.otp.showQr', { defaultValue: 'Show QR' })}
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="h-7 text-xs"
          onClick={() => fileRef.current?.click()}
        >
          <QrCode className="size-3.5" />
          {t('keychain.otp.scanImage', { defaultValue: 'Scan QR image' })}
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="h-7 text-xs"
          onClick={() => void toggleCamera()}
        >
          <Camera className="size-3.5" />
          {cameraOn
            ? t('keychain.otp.stopCamera', { defaultValue: 'Stop camera' })
            : t('keychain.otp.scanCamera', { defaultValue: 'Scan with camera' })}
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file)
              void decodeQrFromImageFile(file)
                .then(applyScannedText)
                .catch(() => applyScannedText(null));
          }}
        />
      </div>
      {qrUrl ? (
        <img
          src={qrUrl}
          alt={t('keychain.otp.qrAlt', { defaultValue: 'OTP enrolment QR code' })}
          className="size-40 rounded-md border border-border bg-white p-1"
        />
      ) : null}
      {cameraOn ? (
        <video
          ref={videoRef}
          className="aspect-video w-full rounded-md border border-border object-cover"
          muted
          playsInline
        />
      ) : null}
    </div>
  );
}
