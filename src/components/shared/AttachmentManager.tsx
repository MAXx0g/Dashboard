'use client';

import { useRef, useState } from 'react';
import {
  ExternalLink,
  ImagePlus,
  Link2,
  Loader2,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import type { AttachmentItem } from '@/types/database';

interface AttachmentManagerProps {
  attachments: AttachmentItem[];
  canEdit: boolean;
  folder: string;
  onChange: (next: AttachmentItem[]) => Promise<void> | void;
}

const IMAGE_EXTENSIONS = /\.(png|jpe?g|gif|webp|avif|svg)(\?.*)?$/i;

export function AttachmentManager({
  attachments,
  canEdit,
  folder,
  onChange,
}: AttachmentManagerProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [addingLink, setAddingLink] = useState(false);
  const [linkName, setLinkName] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploading(true);
    setUploadError(null);
    try {
      const supabase = createClient();
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const path = `${folder}/${Date.now()}-${safeName}`;

      const { error } = await supabase.storage
        .from('studio-media')
        .upload(path, file, { upsert: false });

      if (error) {
        setUploadError(error.message);
        return;
      }

      const {
        data: { publicUrl },
      } = supabase.storage.from('studio-media').getPublicUrl(path);

      const isImage =
        file.type.startsWith('image/') || IMAGE_EXTENSIONS.test(file.name);

      const nextItem: AttachmentItem = {
        id: crypto.randomUUID(),
        name: file.name,
        url: publicUrl,
        kind: isImage ? 'image' : 'link',
      };

      await onChange([...attachments, nextItem]);
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Failed to upload media.'
      );
    } finally {
      setUploading(false);
    }
  }

  async function handleAddLink(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const trimmedUrl = linkUrl.trim();
    if (!trimmedUrl) return;

    const normalizedUrl = /^https?:\/\//i.test(trimmedUrl)
      ? trimmedUrl
      : `https://${trimmedUrl}`;

    const isImage = IMAGE_EXTENSIONS.test(normalizedUrl);
    const nextItem: AttachmentItem = {
      id: crypto.randomUUID(),
      name: linkName.trim() || normalizedUrl,
      url: normalizedUrl,
      kind: isImage ? 'image' : 'link',
    };

    await onChange([...attachments, nextItem]);
    setLinkName('');
    setLinkUrl('');
    setAddingLink(false);
  }

  async function handleRemove(id: string) {
    await onChange(attachments.filter((item) => item.id !== id));
  }

  const images = attachments.filter((item) => item.kind === 'image');
  const links = attachments.filter((item) => item.kind === 'link');

  return (
    <div className="space-y-2.5">
      {images.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {images.map((img) => (
            <div
              key={img.id}
              className="group relative h-16 w-24 overflow-hidden rounded-lg border border-[#272732] bg-[#09090b]"
            >
              <button
                type="button"
                onClick={() => setPreviewUrl(img.url)}
                className="h-full w-full"
                title={img.name}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={img.url}
                  alt={img.name}
                  className="h-full w-full object-cover transition group-hover:scale-105"
                />
              </button>
              {canEdit && (
                <button
                  type="button"
                  onClick={() => void handleRemove(img.id)}
                  className="absolute right-1 top-1 rounded bg-black/75 p-1 text-zinc-300 opacity-0 transition group-hover:opacity-100 hover:text-rose-400"
                  aria-label={`Remove ${img.name}`}
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {links.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {links.map((item) => (
            <div
              key={item.id}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#272732] bg-[#09090b] px-2.5 py-1 text-[11px]"
            >
              <a
                href={item.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-cyan-300 hover:text-cyan-200"
              >
                <ExternalLink className="h-3 w-3" />
                <span className="max-w-[180px] truncate">{item.name}</span>
              </a>
              {canEdit && (
                <button
                  type="button"
                  onClick={() => void handleRemove(item.id)}
                  className="text-zinc-500 transition hover:text-rose-400"
                  aria-label={`Remove ${item.name}`}
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {canEdit && (
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,video/*"
            onChange={(e) => void handleFileUpload(e)}
            className="hidden"
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#272732] bg-[#09090b] px-2.5 py-1 text-[11px] text-zinc-300 transition hover:border-cyan-500/40 hover:text-cyan-200 disabled:opacity-50"
          >
            {uploading ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              <ImagePlus className="h-3 w-3" />
            )}
            Upload Image/Clip
          </button>

          <button
            type="button"
            onClick={() => setAddingLink((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#272732] bg-[#09090b] px-2.5 py-1 text-[11px] text-zinc-300 transition hover:border-violet-500/40 hover:text-violet-200"
          >
            <Link2 className="h-3 w-3" />
            Add Link
          </button>
        </div>
      )}

      {addingLink && canEdit && (
        <form
          onSubmit={handleAddLink}
          className="flex flex-wrap items-center gap-2 rounded-xl border border-[#272732] bg-[#09090b] p-2"
        >
          <input
            type="text"
            value={linkName}
            onChange={(e) => setLinkName(e.target.value)}
            placeholder="Label (optional)"
            className="w-36 rounded-lg border border-[#272732] bg-[#111115] px-2.5 py-1 text-xs text-zinc-100 placeholder:text-zinc-600 focus:outline-none"
          />
          <input
            type="text"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            placeholder="https://..."
            required
            className="min-w-[180px] flex-1 rounded-lg border border-[#272732] bg-[#111115] px-2.5 py-1 text-xs text-zinc-100 placeholder:text-zinc-600 focus:outline-none"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1 rounded-lg bg-violet-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-violet-500"
          >
            <Plus className="h-3 w-3" />
            Add
          </button>
        </form>
      )}

      {uploadError && (
        <p className="text-[11px] text-rose-400">{uploadError}</p>
      )}

      {previewUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
          onClick={() => setPreviewUrl(null)}
        >
          <div
            className="relative max-h-[90vh] max-w-4xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setPreviewUrl(null)}
              className="absolute -right-2 -top-2 rounded-full border border-[#272732] bg-[#111115] p-1.5 text-zinc-200 hover:text-white"
              aria-label="Close preview"
            >
              <X className="h-4 w-4" />
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewUrl}
              alt="Attachment preview"
              className="max-h-[85vh] rounded-xl border border-[#272732] object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
}
