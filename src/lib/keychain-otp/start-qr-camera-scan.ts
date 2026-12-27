import { decodeQrFromImageData } from './decode-qr-from-image-data';

/**
 * Scan QR codes from the camera into `video`. Calls `onResult` with the
 * decoded text once, then stops. Returns a stop function. Throws when
 * the camera is unavailable / permission is denied.
 */
export async function startQrCameraScan(
  video: HTMLVideoElement,
  onResult: (text: string) => void,
): Promise<() => void> {
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: 'environment' },
    audio: false,
  });
  video.srcObject = stream;
  await video.play();
  const canvas = document.createElement('canvas');
  let stopped = false;
  let frame = 0;
  const stop = () => {
    stopped = true;
    cancelAnimationFrame(frame);
    for (const track of stream.getTracks()) track.stop();
    video.srcObject = null;
  };
  const tick = () => {
    if (stopped) return;
    if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && video.videoWidth > 0) {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const context = canvas.getContext('2d', { willReadFrequently: true });
      if (context) {
        context.drawImage(video, 0, 0);
        const text = decodeQrFromImageData(context.getImageData(0, 0, canvas.width, canvas.height));
        if (text) {
          stop();
          onResult(text);
          return;
        }
      }
    }
    frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
  return stop;
}
