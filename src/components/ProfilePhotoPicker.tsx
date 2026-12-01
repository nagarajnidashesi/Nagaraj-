import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Upload,
  Sparkles,
  Check,
  Loader2,
  RefreshCw,
  VideoOff,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useToast } from '../context/ToastContext';

export interface AvatarPreset {
  id: string;
  label: string;
  url: string;
  group: 'student' | 'teacher';
}

export const STUDENT_PLACEHOLDER_AVATARS: AvatarPreset[] = [
  {
    id: 'stu_girl_1',
    label: 'Girl Student 1',
    url: '/src/assets/images/avatar_student_girl_one_1796119208815.jpg',
    group: 'student',
  },
  {
    id: 'stu_boy_1',
    label: 'Boy Student 1',
    url: '/src/assets/images/avatar_student_boy_one_1796119209565.jpg',
    group: 'student',
  },
  {
    id: 'stu_girl_2',
    label: 'Girl Student 2',
    url: '/src/assets/images/avatar_student_girl_two_1796119210361.jpg',
    group: 'student',
  },
  {
    id: 'stu_boy_2',
    label: 'Boy Student 2',
    url: '/src/assets/images/avatar_student_boy_two_1796119210049.jpg',
    group: 'student',
  },
  {
    id: 'stu_hero',
    label: 'Student Uniform',
    url: '/src/assets/images/hero_school_student_1796043646258.jpg',
    group: 'student',
  },
];

export const TEACHER_PLACEHOLDER_AVATARS: AvatarPreset[] = [
  {
    id: 'tch_woman_1',
    label: 'Woman Educator',
    url: '/src/assets/images/avatar_teacher_woman_one_1796119210071.jpg',
    group: 'teacher',
  },
  {
    id: 'tch_man_1',
    label: 'Man Educator',
    url: '/src/assets/images/avatar_teacher_man_one_1796119210398.jpg',
    group: 'teacher',
  },
  {
    id: 'tch_faculty',
    label: 'Senior Faculty',
    url: '/src/assets/images/avatar_teacher_faculty_1796043647078.jpg',
    group: 'teacher',
  },
  {
    id: 'tch_principal',
    label: 'Head Teacher',
    url: '/src/assets/images/avatar_principal_admin_1796043648427.jpg',
    group: 'teacher',
  },
];

type PickerMode = 'avatars' | 'camera' | 'upload';

interface ProfilePhotoPickerProps {
  value: string;
  onChange: (url: string) => void;
  category: 'student' | 'teacher' | 'all';
  entityLabel?: string;
}

async function resizeImageFileToJpegDataUrl(file: File, targetSize = 384): Promise<string> {
  const rawUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read selected image file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Selected file is not a valid image.'));
    el.src = rawUrl;
  });

  const side = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
  const sx = Math.max(0, Math.floor(((img.naturalWidth || img.width) - side) / 2));
  const sy = Math.max(0, Math.floor(((img.naturalHeight || img.height) - side) / 2));

  const canvas = document.createElement('canvas');
  canvas.width = targetSize;
  canvas.height = targetSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas rendering context unavailable.');

  ctx.drawImage(img, sx, sy, side, side, 0, 0, targetSize, targetSize);
  return canvas.toDataURL('image/jpeg', 0.85);
}

export function ProfilePhotoPicker({
  value,
  onChange,
  category,
  entityLabel = 'Profile Photo',
}: ProfilePhotoPickerProps) {
  const { showToast } = useToast();
  const [mode, setMode] = useState<PickerMode>('avatars');
  const [uploading, setUploading] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const avatarChoices = useMemo(() => {
    if (category === 'student') return STUDENT_PLACEHOLDER_AVATARS;
    if (category === 'teacher') return TEACHER_PLACEHOLDER_AVATARS;
    return [...TEACHER_PLACEHOLDER_AVATARS, ...STUDENT_PLACEHOLDER_AVATARS];
  }, [category]);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
    setCameraStarting(false);
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  useEffect(() => {
    setPreviewError(false);
  }, [value]);

  const uploadCompressedDataUrl = async (dataUrl: string, fileName: string) => {
    setUploading(true);
    try {
      const entityType = category === 'all' ? 'user' : category;
      const res = await fetch('/api/uploads/profile-photo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName,
          mimeType: 'image/jpeg',
          dataUrl,
          entityType,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.photoUrl) {
        throw new Error(data.error || 'Failed to upload profile photo.');
      }
      onChange(data.photoUrl);
      showToast('Photo Ready', 'Profile photo uploaded and linked cleanly.', 'success');
    } catch (err) {
      showToast('Upload Failed', err instanceof Error ? err.message : 'Unable to save photo.', 'error');
    } finally {
      setUploading(false);
    }
  };

  const startCamera = async () => {
    setCameraError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Camera access is not supported in this browser. Choose a placeholder avatar or upload a file instead.');
      return;
    }
    stopCamera();
    setCameraStarting(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 640 },
          height: { ideal: 640 },
        },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => undefined);
        }
      });
    } catch (err) {
      const msg =
        err instanceof Error && err.name === 'NotAllowedError'
          ? 'Camera permission was denied. Allow camera access or use a placeholder avatar / image upload.'
          : 'No active camera device was detected. Use image upload or pre-generated avatars below.';
      setCameraError(msg);
      stopCamera();
    } finally {
      setCameraStarting(false);
    }
  };

  const handleModeSwitch = (next: PickerMode) => {
    setMode(next);
    if (next !== 'camera') {
      stopCamera();
    } else {
      startCamera();
    }
  };

  const captureFromCamera = async () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) {
      showToast('Camera Warming Up', 'Wait a moment for the camera preview before capturing.', 'info');
      return;
    }
    const side = Math.min(video.videoWidth, video.videoHeight);
    const sx = Math.floor((video.videoWidth - side) / 2);
    const sy = Math.floor((video.videoHeight - side) / 2);

    const canvas = document.createElement('canvas');
    canvas.width = 360;
    canvas.height = 360;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Mirror snapshot horizontally to match natural selfie preview
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, sx, sy, side, side, 0, 0, canvas.width, canvas.height);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    stopCamera();
    await uploadCompressedDataUrl(dataUrl, `camera_${Date.now()}.jpg`);
    setMode('avatars');
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      showToast('Invalid Format', 'Please pick a JPG, PNG, or WEBP image.', 'error');
      return;
    }
    setUploading(true);
    try {
      const resizedDataUrl = await resizeImageFileToJpegDataUrl(file, 384);
      await uploadCompressedDataUrl(resizedDataUrl, file.name);
    } catch (err) {
      showToast('Image Error', err instanceof Error ? err.message : 'Unable to process image.', 'error');
      setUploading(false);
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-slate-50/80 dark:bg-slate-900/60 p-4 space-y-3.5">
      {/* Header Preview & Mode Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {value && !previewError ? (
            <img
              src={value}
              alt={entityLabel}
              referrerPolicy="no-referrer"
              onError={() => setPreviewError(true)}
              className="w-14 h-14 rounded-2xl object-cover border border-slate-200 dark:border-white/15 bg-slate-200 dark:bg-slate-800 shrink-0"
            />
          ) : (
            <div className="w-14 h-14 rounded-2xl border border-slate-200 dark:border-white/15 bg-indigo-500/10 text-indigo-500 flex items-center justify-center shrink-0">
              <UserIcon className="w-6 h-6" />
            </div>
          )}
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">{entityLabel}</p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {uploading
                ? 'Saving optimized photo...'
                : value.startsWith('/uploads/')
                ? 'Custom captured / uploaded photo'
                : 'Pre-generated school avatar selected'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-white/5 text-[11px] font-semibold">
          <button
            type="button"
            onClick={() => handleModeSwitch('avatars')}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg transition-colors whitespace-nowrap ${
              mode === 'avatars'
                ? 'bg-white dark:bg-indigo-600 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            Avatars
          </button>
          <button
            type="button"
            onClick={() => handleModeSwitch('camera')}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg transition-colors whitespace-nowrap ${
              mode === 'camera'
                ? 'bg-white dark:bg-indigo-600 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Camera className="w-3.5 h-3.5" />
            Camera
          </button>
          <button
            type="button"
            onClick={() => handleModeSwitch('upload')}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg transition-colors whitespace-nowrap ${
              mode === 'upload'
                ? 'bg-white dark:bg-indigo-600 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Upload className="w-3.5 h-3.5" />
            Upload
          </button>
        </div>
      </div>

      {/* Mode 1: Pre-Generated Placeholder Avatars */}
      {mode === 'avatars' && (
        <div className="grid grid-cols-4 sm:grid-cols-5 gap-2.5">
          {avatarChoices.map((preset) => {
            const selected = value === preset.url;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onChange(preset.url)}
                className={`group relative rounded-xl overflow-hidden border-2 transition-all text-left focus:outline-none ${
                  selected
                    ? 'border-indigo-500 ring-2 ring-indigo-500/30'
                    : 'border-transparent hover:border-slate-300 dark:hover:border-white/25'
                }`}
              >
                <img
                  src={preset.url}
                  alt={preset.label}
                  referrerPolicy="no-referrer"
                  className="w-full aspect-square object-cover bg-slate-200 dark:bg-slate-800"
                />
                {selected && (
                  <span className="absolute top-1 right-1 w-5 h-5 rounded-full bg-indigo-600 text-white flex items-center justify-center shadow">
                    <Check className="w-3 h-3" />
                  </span>
                )}
                <span className="block px-1.5 py-1 text-[10px] font-medium text-slate-700 dark:text-slate-200 truncate bg-white/90 dark:bg-slate-950/80">
                  {preset.label}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Mode 2: Device Camera Capture */}
      {mode === 'camera' && (
        <div className="space-y-3">
          {cameraError ? (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-700 dark:text-amber-300 flex items-start gap-2.5">
              <VideoOff className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="space-y-2">
                <p>{cameraError}</p>
                <button
                  type="button"
                  onClick={startCamera}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-semibold"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Retry Camera
                </button>
              </div>
            </div>
          ) : (
            <div className="relative mx-auto w-full max-w-[280px] aspect-square rounded-2xl overflow-hidden bg-slate-950 border border-slate-300 dark:border-white/15">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-cover -scale-x-100"
              />
              {cameraStarting && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/80 text-white text-xs gap-2">
                  <Loader2 className="w-5 h-5 animate-spin text-indigo-400" />
                  Starting device camera...
                </div>
              )}
            </div>
          )}

          {cameraActive && (
            <div className="flex items-center justify-center gap-2.5">
              <button
                type="button"
                disabled={uploading}
                onClick={captureFromCamera}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-xs font-semibold"
              >
                {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5" />}
                {uploading ? 'Saving Snapshot...' : 'Capture Photo'}
              </button>
              <button
                type="button"
                onClick={() => {
                  stopCamera();
                  setMode('avatars');
                }}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-white/15 text-xs font-medium text-slate-600 dark:text-slate-300"
              >
                <X className="w-3.5 h-3.5" />
                Close Camera
              </button>
            </div>
          )}
        </div>
      )}

      {/* Mode 3: Upload Image File */}
      {mode === 'upload' && (
        <div className="rounded-xl border border-dashed border-slate-300 dark:border-white/20 p-4 text-center space-y-2.5">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-xs font-semibold"
          >
            {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
            {uploading ? 'Optimizing & Uploading...' : 'Choose JPG / PNG / WEBP Photo'}
          </button>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Photos are auto-cropped to 1:1 square (384×384) and saved securely on the server.
          </p>
        </div>
      )}
    </div>
  );
}
