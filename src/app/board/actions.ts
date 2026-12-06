"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { getIsAdmin } from "@/lib/admin";
import { isBoardCategory, DEFAULT_BOARD_CATEGORY } from "@/lib/board-categories";
import { isRateLimited } from "@/lib/rate-limit";
import { forgetTranslations } from "@/i18n/content";
import { checkComment, isVoteValue, MAX_POST_PHOTOS, nextVote } from "@/lib/community-rules";
import { checkPhoto, fetchMyVote, PHOTO_BUCKET, photosColumnReady, removePhotos } from "@/lib/community";

export type PostFormState = { error?: string };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HOUR = 60 * 60 * 1000;

export async function createPost(
  _prevState: PostFormState,
  formData: FormData
): Promise<PostFormState> {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/login?callbackUrl=%2Fboard%2Fwrite");
  }
  const userId = session.user.id;

  const title = (formData.get("title") as string)?.trim();
  const body = (formData.get("body") as string)?.trim();
  const categoryInput = formData.get("category");
  const category = isBoardCategory(categoryInput) ? categoryInput : DEFAULT_BOARD_CATEGORY;

  if (!title) return { error: "タイトルを入力してください。" };
  if (title.length > 100) return { error: "タイトルは100文字以内で入力してください。" };
  if (!body) return { error: "本文を入力してください。" };
  if (body.length > 2000) return { error: "本文は2000文字以内で入力してください。" };

  // 사진(선택, 최대 4장): 올리기 전에 전부 검사한다. 하나라도 틀리면 아무것도 올리지 않는다.
  const photos = formData.getAll("photos").filter((f): f is File => f instanceof File && f.size > 0);
  if (photos.length > MAX_POST_PHOTOS) return { error: "写真は最大4枚までです。" };
  const exts: string[] = [];
  for (const photo of photos) {
    const checked = await checkPhoto(photo);
    if (!checked.ok) return { error: checked.error };
    exts.push(checked.ext);
  }
  if (photos.length > 0 && !(await photosColumnReady())) {
    return { error: "写真の投稿は準備中です。写真なしで投稿してください。" };
  }

  // 누구나 가입해서 쓸 수 있는 공개 게시판이라, 광고성 도배를 막기 위해 1시간에 5건까지만 허용한다.
  if (await isRateLimited(`post:user:${userId}`, { max: 5, windowMs: HOUR, lockMs: HOUR })) {
    return { error: "投稿の回数が多すぎます。しばらくしてからもう一度お試しください。" };
  }

  const photoUrls: string[] = [];
  for (const [i, photo] of photos.entries()) {
    const path = `${userId}/post-${Date.now()}-${i}.${exts[i]}`;
    const { error: uploadError } = await supabaseAdmin.storage
      .from(PHOTO_BUCKET)
      .upload(path, photo, { contentType: photo.type, upsert: false });
    if (uploadError) {
      await removePhotos(photoUrls);
      return { error: "写真のアップロードに失敗しました。しばらくしてからもう一度お試しください。" };
    }
    photoUrls.push(supabaseAdmin.storage.from(PHOTO_BUCKET).getPublicUrl(path).data.publicUrl);
  }

  const { data: created, error } = await supabaseAdmin
    .from("posts")
    .insert({ user_id: userId, title, body, category, ...(photoUrls.length > 0 ? { photo_urls: photoUrls } : {}) })
    .select("id")
    .single();

  if (error || !created) {
    await removePhotos(photoUrls);
    return { error: "投稿に失敗しました。" };
  }

  revalidatePath("/board");
  redirect(`/board/${created.id}`);
}

export async function deletePost(postId: string) {
  const session = await auth();
  if (!session?.user) return;
  if (!UUID_RE.test(postId)) return;

  const { data: post } = await supabaseAdmin.from("posts").select("*").eq("id", postId).maybeSingle();
  if (!post) return;

  const canDelete = post.user_id === session.user.id || (await getIsAdmin());
  if (!canDelete) return;

  // 댓글은 글과 함께 지워진다(FK). 번역 캐시에서도 빼기 위해 먼저 본문을 읽어 둔다.
  const { data: comments } = await supabaseAdmin.from("post_comments").select("body").eq("post_id", postId);
  const { error } = await supabaseAdmin.from("posts").delete().eq("id", postId);
  if (error) return;
  await removePhotos(Array.isArray(post.photo_urls) ? post.photo_urls : []);
  await forgetTranslations([post.title, post.body, ...((comments ?? []) as { body: string }[]).map((c) => c.body)]);
  revalidatePath("/board");
  redirect("/board");
}

// いいね(1)/いまいち(-1). 같은 버튼을 다시 누르면 취소. 한 사람이 한 글에 한 표(DB 기본키가 보장).
export async function votePost(postId: string, pressed: number) {
  const session = await auth();
  if (!session?.user?.id) redirect(`/login?callbackUrl=${encodeURIComponent(`/board/${postId}`)}`);
  if (!UUID_RE.test(postId) || !isVoteValue(pressed)) return;
  const userId = session.user.id;

  const current = await fetchMyVote(userId, postId);
  const next = nextVote(current, pressed);
  if (next === null) {
    await supabaseAdmin.from("post_votes").delete().eq("post_id", postId).eq("user_id", userId);
  } else {
    await supabaseAdmin.from("post_votes").upsert({ post_id: postId, user_id: userId, value: next }, { onConflict: "post_id,user_id" });
  }
  revalidatePath(`/board/${postId}`);
  revalidatePath("/board");
}

export type CommentFormState = { error?: string; ok?: number };

export async function addComment(postId: string, _prev: CommentFormState, formData: FormData): Promise<CommentFormState> {
  const session = await auth();
  if (!session?.user?.id) redirect(`/login?callbackUrl=${encodeURIComponent(`/board/${postId}`)}`);
  if (!UUID_RE.test(postId)) return { error: "投稿に失敗しました。" };
  const userId = session.user.id;

  const checked = checkComment(formData.get("body"));
  if (!checked.ok) {
    return { error: checked.error === "empty" ? "コメントを入力してください。" : "コメントは1000文字以内で入力してください。" };
  }
  if (await isRateLimited(`comment:user:${userId}`, { max: 20, windowMs: HOUR, lockMs: HOUR })) {
    return { error: "コメントの回数が多すぎます。しばらくしてからもう一度お試しください。" };
  }
  const { error } = await supabaseAdmin.from("post_comments").insert({ post_id: postId, user_id: userId, body: checked.body });
  if (error) return { error: "投稿に失敗しました。" };
  revalidatePath(`/board/${postId}`);
  return { ok: Date.now() };
}

export async function deleteComment(commentId: string, postId: string) {
  const session = await auth();
  if (!session?.user?.id) return;
  if (!UUID_RE.test(commentId)) return;
  const { data: comment } = await supabaseAdmin.from("post_comments").select("user_id, body").eq("id", commentId).maybeSingle();
  if (!comment) return;
  if (comment.user_id !== session.user.id && !(await getIsAdmin())) return;
  const { error } = await supabaseAdmin.from("post_comments").delete().eq("id", commentId);
  if (error) return;
  await forgetTranslations([comment.body]);
  revalidatePath(`/board/${postId}`);
}
