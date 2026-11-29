'use client';

import { IMAGE_TYPES, MAX_IMAGE_BYTES, SUPPORT_MAX_PHOTOS, supportMessageSchema, type SupportMessage } from '@repo/shared';
import { Camera, CheckCircle2, Loader2, X } from 'lucide-react';
import { useState, type ChangeEvent, type FormEvent } from 'react';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { cn } from '../lib/utils';
import { CheckoutError, sendSupportMessage, uploadSupportPhoto } from './checkout-client';
import { useStore } from './store-context';

const TOPICS: { value: SupportMessage['topic']; label: string }[] = [
  { value: 'order', label: 'Заказ' },
  { value: 'delivery', label: 'Доставка' },
  { value: 'returns', label: 'Возврат' },
  { value: 'product', label: 'Товар' },
  { value: 'other', label: 'Другое' },
];

const field = 'h-11 rounded-xl bg-background';

interface Photo {
  id: string;
  preview: string;
  ticket?: string;
  failed?: boolean;
}

/** Phone photos are large (and may be HEIC): re-encode as a JPEG of at most 1600px. Falls back to the original file. */
async function shrink(file: File): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
    if (blob) return blob;
  } catch {
    // the browser can't decode it: send the original if the server accepts it
  }
  return file;
}

/** /pages/support: a form whose message reaches the store team in Telegram. */
export function SupportView() {
  const { store } = useStore();
  const [topic, setTopic] = useState<SupportMessage['topic']>('order');
  const [invalid, setInvalid] = useState<Partial<Record<keyof SupportMessage, boolean>>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const uploading = photos.some((p) => !p.ticket && !p.failed);

  const patchPhoto = (id: string, patch: Partial<Photo>) => setPhotos((ps) => ps.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  const removePhoto = (id: string) =>
    setPhotos((ps) => {
      const gone = ps.find((p) => p.id === id);
      if (gone) URL.revokeObjectURL(gone.preview);
      return ps.filter((p) => p.id !== id);
    });

  function addPhotos(e: ChangeEvent<HTMLInputElement>) {
    const files = [...(e.target.files ?? [])].slice(0, SUPPORT_MAX_PHOTOS - photos.length);
    e.target.value = ''; // the same file can be picked again after removing it
    for (const file of files) {
      const photo: Photo = { id: crypto.randomUUID(), preview: URL.createObjectURL(file) };
      setPhotos((ps) => [...ps, photo]);
      void shrink(file)
        .then((blob) => {
          if (!(IMAGE_TYPES as readonly string[]).includes(blob.type) || blob.size > MAX_IMAGE_BYTES) throw new Error('unsupported');
          return uploadSupportPhoto(store.slug, blob);
        })
        .then((ticket) => patchPhoto(photo.id, { ticket }))
        .catch(() => patchPhoto(photo.id, { failed: true }));
    }
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const orderNumber = String(data.get('orderNumber') ?? '').trim();
    const parsed = supportMessageSchema.safeParse({
      name: data.get('name'),
      email: data.get('email'),
      message: data.get('message'),
      topic,
      ...(orderNumber ? { orderNumber } : {}),
      photos: photos.flatMap((p) => (p.ticket ? [p.ticket] : [])),
    });
    if (!parsed.success) {
      setInvalid(Object.fromEntries(parsed.error.issues.map((i) => [i.path[0], true])));
      return;
    }
    setInvalid({});
    setError(null);
    setBusy(true);
    try {
      await sendSupportMessage(store.slug, parsed.data);
      photos.forEach((p) => URL.revokeObjectURL(p.preview));
      setPhotos([]);
      setSent(true);
    } catch (err) {
      setError(
        err instanceof CheckoutError && err.status === 429
          ? 'Слишком много сообщений. Попробуйте через минуту.'
          : 'Не удалось отправить сообщение. Попробуйте позже.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="px-page mx-auto max-w-2xl pt-10 pb-16">
      <p className="label-xs text-muted-foreground">Помощь</p>
      <h1 className="title-xl mt-1 text-4xl sm:text-6xl">Поддержка</h1>
      <p className="mt-4 text-sm text-muted-foreground">
        Вопрос по заказу, доставке или товару? Напишите нам — сообщение сразу придёт команде {store.name}, ответим на почту в течение рабочего дня.
      </p>

      {sent ? (
        <div role="status" className="mt-10 flex flex-col items-center gap-3 rounded-2xl bg-muted p-10 text-center animate-in fade-in duration-300">
          <CheckCircle2 className="size-10" strokeWidth={1.5} />
          <p className="font-medium">Сообщение отправлено</p>
          <p className="text-sm text-muted-foreground">Спасибо! Мы ответим на указанную почту.</p>
          <Button variant="outline" className="mt-2 rounded-xl" onClick={() => setSent(false)}>
            Написать ещё
          </Button>
        </div>
      ) : (
        <form onSubmit={submit} noValidate className="mt-10 flex flex-col gap-5">
          <fieldset>
            <legend className="text-xs text-muted-foreground">Тема</legend>
            <div className="mt-2 flex flex-wrap gap-2" role="radiogroup">
              {TOPICS.map((t) => (
                <button
                  key={t.value}
                  type="button"
                  role="radio"
                  aria-checked={topic === t.value}
                  onClick={() => setTopic(t.value)}
                  className={cn(
                    'rounded-full border px-4 py-1.5 text-sm transition-colors',
                    topic === t.value ? 'border-foreground bg-foreground text-background' : 'border-border hover:border-foreground',
                  )}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </fieldset>

          <div className="grid gap-5 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="sp-name" className="text-xs text-muted-foreground">Имя</Label>
              <Input id="sp-name" name="name" autoComplete="name" aria-invalid={invalid.name} className={field} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="sp-email" className="text-xs text-muted-foreground">Email для ответа</Label>
              <Input id="sp-email" name="email" type="email" autoComplete="email" aria-invalid={invalid.email} className={field} />
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="sp-order" className="text-xs text-muted-foreground">Номер заказа (если есть)</Label>
            <Input id="sp-order" name="orderNumber" inputMode="numeric" aria-invalid={invalid.orderNumber} className={field} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="sp-message" className="text-xs text-muted-foreground">Сообщение</Label>
            <textarea
              id="sp-message"
              name="message"
              rows={6}
              maxLength={2000}
              aria-invalid={invalid.message}
              className="w-full rounded-xl border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-destructive"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <p className="text-xs text-muted-foreground">Фото (необязательно)</p>
            <div className="flex flex-wrap gap-2">
              {photos.map((p) => (
                <div key={p.id} className="relative size-20 overflow-hidden rounded-xl border border-border bg-background">
                  <img src={p.preview} alt="" className={cn('size-full object-cover', (!p.ticket || p.failed) && 'opacity-50')} />
                  {!p.ticket && !p.failed && <Loader2 className="absolute inset-0 m-auto size-5 animate-spin" aria-label="Загружается" />}
                  {p.failed && <span className="absolute inset-x-0 bottom-0 bg-destructive py-0.5 text-center text-[10px] text-white">Ошибка</span>}
                  <button
                    type="button"
                    onClick={() => removePhoto(p.id)}
                    aria-label="Удалить фото"
                    className="absolute top-1 right-1 rounded-full bg-background/90 p-0.5 shadow-sm hover:bg-background"
                  >
                    <X className="size-3.5" />
                  </button>
                </div>
              ))}
              {photos.length < SUPPORT_MAX_PHOTOS && (
                <label className="flex size-20 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-input bg-background text-muted-foreground transition-colors hover:border-foreground hover:text-foreground has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/50">
                  <Camera className="size-5" strokeWidth={1.5} />
                  <span className="text-[10px]">Добавить</span>
                  {/* No `capture`: phones offer both the camera and the gallery. */}
                  <input type="file" accept="image/*" multiple onChange={addPhotos} className="sr-only" aria-label="Добавить фото" />
                </label>
              )}
            </div>
            <p className="text-xs text-muted-foreground">До {SUPPORT_MAX_PHOTOS} фото: повреждение, брак, этикетка — так мы разберёмся быстрее.</p>
          </div>

          {Object.keys(invalid).length > 0 && (
            <p role="alert" className="text-sm text-destructive">
              Проверьте выделенные поля: имя, корректный email и сообщение от 10 символов.
            </p>
          )}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}

          <Button type="submit" disabled={busy || uploading} className="h-12 rounded-xl text-sm font-bold uppercase tracking-wide">
            {busy ? 'Отправляем…' : uploading ? 'Загружаем фото…' : 'Отправить'}
          </Button>
        </form>
      )}
    </div>
  );
}
