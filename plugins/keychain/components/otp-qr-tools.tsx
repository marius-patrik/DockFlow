<<<<<<<< HEAD:plugins/keychain/components/otp-qr-tools.tsx
import { Camera, QrCode } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/toast';
========
import { Tip } from '@dockflow/lib/components/Tip';
import { Button } from '@dockflow/lib/components/ui/button';
import { toast } from '@dockflow/lib/components/ui/toast';
>>>>>>>> origin/agent/strangler-database:plugins/keychain/components/otp-code.tsx
import {
  decodeQrFromImageFile,
  otpQrDataUrl,
  parseOtpInput,
  startQrCameraScan,
<<<<<<<< HEAD:plugins/keychain/components/otp-qr-tools.tsx
} from '@/lib/keychain-otp';
import type { OtpSecretConfig } from '@/lib/keychain-types';
========
} from '@dockflow/plugin-keychain/functions/keychain-otp';
import type { OtpSecretConfig } from '@dockflow/plugin-keychain/functions/keychain-types';
import { cn } from 'cn';
import { Camera, QrCode } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CopyButton } from './fields';
import { RefreshCw } from './icon';

/**
 * Live one-time code with countdown. TOTP re-renders every 250ms and the
 * bar drains over the period; HOTP shows the next counter value and only
 * advances when the user presses "next" (persisted via onAdvance).
 */
export function OtpCodeView({
  config,
  clipboardClearSeconds,
  onAdvance,
}: {
  config: OtpSecretConfig;
  clipboardClearSeconds: number;
  onAdvance?: ((nextCounter: number) => void) | undefined;
}) {
  const { t } = useTranslation();
  const [, setTick] = useState(0);
  useEffect(() => {
    if (config.kind !== 'totp') return;
    const timer = setInterval(() => setTick((tick) => tick + 1), 250);
    return () => clearInterval(timer);
  }, [config.kind]);

  let code = '';
  let error = '';
  try {
    code = config.secret ? otpCode(config) : '';
  } catch {
    error = t('keychain.otp.invalidSecret', { defaultValue: 'Invalid OTP secret' });
  }
  const remaining = otpRemainingMs(config);
  const fraction = config.kind === 'totp' ? remaining / (config.period * 1000) : 0;
  const secondsLeft = Math.ceil(remaining / 1000);

  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs font-medium text-muted-foreground">
        {t('keychain.otp.code', { defaultValue: 'One-time code' })}
        {config.issuer ? ` · ${config.issuer}` : ''}
      </span>
      {error ? (
        <span className="text-sm text-destructive">{error}</span>
      ) : (
        <div className="flex items-center gap-1">
          <span className="min-w-0 flex-1 font-mono text-lg tracking-widest">
            {code ? formatOtpCode(code) : '—'}
          </span>
          {config.kind === 'totp' ? (
            <span
              className={cn(
                'shrink-0 text-xs tabular-nums',
                secondsLeft <= 5 ? 'text-destructive' : 'text-muted-foreground',
              )}
            >
              {secondsLeft}s
            </span>
          ) : onAdvance ? (
            <Tip content={t('keychain.otp.next', { defaultValue: 'Next code' })}>
              <Button
                size="icon-sm"
                variant="ghost"
                className="size-6 shrink-0"
                onClick={() => onAdvance(config.counter + 1)}
                aria-label={t('keychain.otp.next', { defaultValue: 'Next code' })}
              >
                <RefreshCw className="size-3.5" />
              </Button>
            </Tip>
          ) : null}
          <CopyButton
            value={code}
            label={t('keychain.otp.copyCode', { defaultValue: 'Copy one-time code' })}
            clipboardClearSeconds={clipboardClearSeconds}
          />
        </div>
      )}
      {config.kind === 'totp' && !error ? (
        <div className="h-1 overflow-hidden rounded-full bg-muted">
          <div
            className={cn(
              'h-full rounded-full',
              secondsLeft <= 5 ? 'bg-destructive' : 'bg-primary',
            )}
            style={{ width: `${Math.round(fraction * 100)}%` }}
          />
        </div>
      ) : null}
    </div>
  );
}
>>>>>>>> origin/agent/strangler-database:plugins/keychain/components/otp-code.tsx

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
