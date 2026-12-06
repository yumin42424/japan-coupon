"use client";

import { useActionState, useState } from "react";
import { AlertCircle, Camera } from "lucide-react";
import { shrinkInputFiles } from "@/lib/shrink-image";
import { MAX_POST_PHOTOS } from "@/lib/community-rules";
import { createPost, type PostFormState } from "../actions";
import { BOARD_CATEGORIES, DEFAULT_BOARD_CATEGORY, type BoardCategory } from "@/lib/board-categories";
import { useT } from "@/i18n/client";

const initialState: PostFormState = {};

export function PostForm({ initialCategory }: { initialCategory?: BoardCategory }) {
  const t = useT();
  const [state, formAction, pending] = useActionState(createPost, initialState);
  const [category, setCategory] = useState<BoardCategory>(initialCategory ?? DEFAULT_BOARD_CATEGORY);
  const [previews, setPreviews] = useState<string[]>([]);
  const [photoError, setPhotoError] = useState(false);
  const [shrinking, setShrinking] = useState(false);

  // 사진은 최대 4장. 휴대폰 사진은 업로드 한도를 넘기 쉬워서 브라우저에서 먼저 줄인다(lib/shrink-image.ts).
  const handlePhotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.currentTarget;
    const count = input.files?.length ?? 0;
    if (count > MAX_POST_PHOTOS) {
      input.value = "";
      setPreviews([]);
      setPhotoError(true);
      return;
    }
    setPhotoError(false);
    setShrinking(true);
    const files = await shrinkInputFiles(input);
    setShrinking(false);
    setPreviews(files.map((f) => URL.createObjectURL(f)));
  };

  return (
    <form action={formAction} className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-5 shadow-card">
      <input type="hidden" name="category" value={category} />

      <div className="flex flex-col gap-1.5">
        <span className="text-body font-medium">{t("カテゴリ")}</span>
        <div className="flex flex-wrap gap-1.5">
          {BOARD_CATEGORIES.map((c) => (
            <button
              key={c.value}
              type="button"
              onClick={() => setCategory(c.value)}
              className={`rounded-lg px-3 py-1.5 text-caption font-medium transition ${
                category === c.value
                  ? "btn-glossy border-transparent text-primary-foreground"
                  : "border border-border bg-background text-muted hover:border-primary/40 hover:text-foreground"
              }`}
            >
              {t(c.ja)}
            </button>
          ))}
        </div>
      </div>

      {category === "boast" && (
        <p className="rounded-lg bg-primary/5 px-3 py-2 text-caption text-primary">
          {t("旅行の思い出やお得だったお店を自慢してください。いいねが多い投稿は「ベスト」に選ばれます。")}
        </p>
      )}

      <label className="flex flex-col gap-1 text-body font-medium">
        {t("タイトル")}
        <input
          type="text"
          name="title"
          required
          className="rounded-lg border border-border bg-background px-3 py-2 font-normal outline-none focus:border-primary"
        />
      </label>

      <label className="flex flex-col gap-1 text-body font-medium">
        {t("本文")}
        <textarea
          name="body"
          required
          rows={8}
          className="rounded-lg border border-border bg-background px-3 py-2 font-normal outline-none focus:border-primary"
        />
      </label>

      <div className="flex flex-col gap-1.5">
        <label className="flex w-fit cursor-pointer items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-caption font-medium text-muted transition hover:border-primary/40 hover:text-foreground">
          <Camera className="h-3.5 w-3.5" />
          {t("写真（任意・最大4枚）")}
          <input
            type="file"
            name="photos"
            multiple
            accept="image/jpeg,image/png,image/webp"
            onChange={handlePhotos}
            className="hidden"
          />
        </label>
        {photoError && (
          <p className="text-caption text-primary" role="alert">
            {t("写真は最大4枚までです。")}
          </p>
        )}
        {previews.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {previews.map((src) => (
              <span key={src} className="h-16 w-16 overflow-hidden rounded-lg border border-border">
                {/* eslint-disable-next-line @next/next/no-img-element -- blob: URLのローカルプレビューはnext/imageの対象外 */}
                <img src={src} alt="" className="h-full w-full object-cover" />
              </span>
            ))}
          </div>
        )}
      </div>

      {state.error && (
        <p className="flex items-center gap-1.5 text-body text-primary" role="alert">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {t(state.error)}
        </p>
      )}

      <button
        type="submit"
        disabled={pending || shrinking}
        className="btn-glossy self-start rounded-lg px-5 py-2.5 text-body font-bold text-primary-foreground transition hover:brightness-105 disabled:opacity-50"
      >
        {pending ? t("投稿中...") : t("投稿する")}
      </button>
    </form>
  );
}
