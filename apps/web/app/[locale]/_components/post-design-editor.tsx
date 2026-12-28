"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { Minus, MessageCircleMore, PenLine, Scan, Undo2, X, ArrowUp, Check } from "lucide-react";
import { editedPostCopy, postTextRegions, postRatios, type PostArtwork } from "@markos/shared-types";
import { useModalDialog } from "./use-modal-dialog";

/* Object URLs only exist in the browser. */
/* eslint-disable @next/next/no-img-element */

export type TranslatePost = (en: string, ar: string) => string;

export function PostDesignEditor({
  preview,
  src,
  caption,
  artwork,
  busy,
  error,
  close,
  save,
  t
}: {
  src: string;
  caption: string;
  artwork?: PostArtwork;
  preview: (artwork: PostArtwork) => Promise<{ base64Data: string }>;
  busy: boolean;
  error: string;
  close: () => void;
  save: (artwork: PostArtwork, caption: string) => void;
  t: TranslatePost;
}) {
  const [draft, setDraft] = useState(artwork);
  const regions = draft ? postTextRegions(draft) : null;
  const [layer, setLayer] = useState<"title" | "detail">("title");
  const [typing, type] = useState(false);
  const textBox = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (typing) {
      textBox.current?.focus();
      textBox.current?.select();
    }
  }, [layer, typing]);
  const [copy, setCopy] = useState(caption);
  const [tool, setTool] = useState<"text" | "markup" | "resize">("text");
  const [stroke, setStroke] = useState<PostArtwork["strokes"][number]>([]);
  const points = useRef<PostArtwork["strokes"][number]>([]);
  const { dialogRef, onCancel, onKeyDown } = useModalDialog({ onClose: close, closeDisabled: busy });

  const [live, setLive] = useState<{ url: string; layers: PostArtwork }>();
  const [previewState, setPreviewState] = useState<"loading" | "failed" | "ready">("ready");
  const renderer = useRef(preview);
  useEffect(() => {
    renderer.current = preview;
  }, [preview]);
  useEffect(() => {
    const next = draft;
    if (!next || next === artwork) return;
    let current = true;
    setPreviewState("loading");
    const timer = setTimeout(() => {
      void renderer
        .current(next)
        .then(({ base64Data }) => {
          if (current) {
            setLive({ url: "data:image/jpeg;base64," + base64Data, layers: next });
            setPreviewState("ready");
          }
        })
        .catch(() => {
          if (current) setPreviewState("failed");
        });
    }, 350);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [draft, artwork]);
  function point(e: PointerEvent<SVGSVGElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height))
    };
  }
  function finishStroke() {
    const saved = points.current;
    points.current = [];
    setStroke([]);
    if (saved.length < 2) return;
    setDraft((previous) => (previous ? { ...previous, strokes: [...previous.strokes, saved] } : previous));
  }

  return (
    <dialog ref={dialogRef} onCancel={onCancel} onKeyDown={onKeyDown} className="post-editor-dialog" data-editing={!!draft} aria-labelledby="post-editor-title">
      <header>
        <div>
          <h2 id="post-editor-title">{draft ? t("Edit post", "تعديل المنشور") : t("Post preview", "معاينة المنشور")}</h2>
          {draft ? (
            <small>
              {draft.ratio} {draft.ratio === "4:5" ? t("Portrait", "عمودي") : draft.ratio === "3:4" ? t("Tall", "طولي") : t("Square", "مربّع")}
            </small>
          ) : null}
        </div>
        <button type="button" className="post-icon-action" onClick={close} disabled={busy} aria-label={t("Close preview", "إغلاق المعاينة")}>
          <X size={20} />
        </button>
      </header>
      <div className={draft ? "post-editor-body post-editor-body-edit" : "post-editor-body"}>
        <div className="post-editor-stage">
          {previewState !== "ready" ? (
            <span role="status">
              {previewState === "loading"
                ? t("Updating preview…", "تحديث المعاينة…")
                : t("Preview couldn’t refresh. Try saving again.", "تعذر تحديث المعاينة. حاول الحفظ مجدداً.")}
            </span>
          ) : null}
          <div className="post-editor-art">
            <img src={live?.url ?? src} alt={t("Rendered post artwork", "تصميم المنشور")} />
            {draft ? (
              <button
                type="button"
                className="post-apply"
                aria-label={t("Save edits", "حفظ التعديلات")}
                disabled={busy}
                onClick={() => {
                  const clean = typing ? editedPostCopy(draft[layer]) : draft[layer];
                  save(clean === draft[layer] ? draft : { ...draft, [layer]: clean }, copy);
                }}
              >
                <Check size={22} />
              </button>
            ) : null}
            {draft && regions && tool === "text" ? (
              <div
                className="post-layer-targets"
                style={{
                  top: regions.top * 100 + "%",
                  height: regions.height * 100 + "%",
                  gridTemplateRows: regions.title + "fr " + (1 - regions.title) + "fr"
                }}
              >
                {(["title", "detail"] as const).map((key) => (
                  <button
                    type="button"
                    key={key}
                    aria-label={key === "title" ? t("Select headline", "اختر العنوان") : t("Select details", "اختر التفاصيل")}
                    aria-pressed={layer === key}
                    onClick={() => {
                      setLayer(key);
                      type(true);
                    }}
                  />
                ))}
              </div>
            ) : null}
            {draft && artwork && tool === "markup" ? (
              <svg
                viewBox="0 0 1000 1000"
                preserveAspectRatio="none"
                aria-label={t("Draw on the post preview", "ارسم على معاينة المنشور")}
                className="post-editor-drawing"
                onPointerDown={(e) => {
                  if (busy || !e.isPrimary || draft.strokes.length >= 16) return;
                  e.currentTarget.setPointerCapture(e.pointerId);
                  points.current = [point(e)];
                  setStroke(points.current);
                }}
                onPointerMove={(e) => {
                  if (!e.currentTarget.hasPointerCapture(e.pointerId) || !points.current.length || points.current.length >= 250) return;
                  points.current = [...points.current, point(e)];
                  setStroke(points.current);
                }}
                onPointerUp={finishStroke}
                onLostPointerCapture={finishStroke}
              >
                {[...draft.strokes.slice(live?.layers.strokes.length ?? artwork.strokes.length), stroke].map((line, index) => (
                  <polyline
                    key={index}
                    points={line.map(({ x, y }) => `${x * 1000},${y * 1000}`).join(" ")}
                    fill="none"
                    stroke={draft.accent ?? "#6fe2e0"}
                    strokeWidth="6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                ))}
              </svg>
            ) : null}
          </div>
          {!draft && caption ? <p dir="auto">{caption}</p> : null}
        </div>
        {draft ? (
          <form
            className="post-editor-controls"
            onSubmit={(e) => {
              e.preventDefault();
              if (typing) {
                const clean = editedPostCopy(draft[layer]);
                if (clean !== draft[layer]) setDraft({ ...draft, [layer]: clean });
                type(false);
              } else save(draft, copy);
            }}
          >
            <div hidden={typing} className="post-inline-actions" aria-label={t("Editing tools", "أدوات التعديل")}>
              <button
                type="button"
                aria-pressed={tool === "text"}
                onClick={() => {
                  setTool("text");
                  type(true);
                }}
              >
                <MessageCircleMore size={20} />
                {t("Edit box", "تعديل النص")}
              </button>
              <button
                type="button"
                disabled={busy || (tool === "markup" ? !draft.strokes.length : !draft[layer])}
                onClick={() => {
                  if (tool === "markup") setDraft({ ...draft, strokes: draft.strokes.slice(0, -1) });
                  else {
                    setTool("text");
                    setDraft({ ...draft, [layer]: "" });
                  }
                }}
              >
                <Minus size={15} />
                {t("Remove", "إزالة")}
              </button>
              <button type="button" aria-pressed={tool === "markup"} onClick={() => setTool(tool === "markup" ? "text" : "markup")}>
                <PenLine size={15} />
                {t("Markup", "الرسم")}
              </button>
              <button type="button" aria-pressed={tool === "resize"} onClick={() => setTool(tool === "resize" ? "text" : "resize")}>
                <Scan size={15} />
                {t("Resize", "الحجم")}
              </button>
            </div>
            {tool === "text" ? (
              <>
                {typing ? (
                  <div className="post-text-row">
                    <input
                      key={layer}
                      ref={textBox}
                      dir="auto"
                      aria-label={layer === "title" ? t("Headline on image", "العنوان على الصورة") : t("Details on image", "التفاصيل على الصورة")}
                      disabled={busy}
                      maxLength={layer === "title" ? 100 : 190}
                      value={draft[layer]}
                      onChange={(e) => setDraft({ ...draft, [layer]: e.target.value })}
                    />
                    <button type="submit" disabled={busy} aria-label={t("Apply text", "تطبيق النص")}>
                      <ArrowUp size={22} />
                    </button>
                  </div>
                ) : null}
                <details className="post-caption-control">
                  <summary>{t("Instagram caption", "وصف إنستغرام")}</summary>
                  <label>
                    <textarea
                      aria-label={t("Instagram caption", "وصف إنستغرام")}
                      dir="auto"
                      rows={4}
                      maxLength={2200}
                      value={copy}
                      onChange={(e) => setCopy(e.target.value)}
                    />
                  </label>
                </details>
              </>
            ) : tool === "markup" ? (
              <>
                <p>{t("Draw directly on the post. Undo removes the last stroke.", "ارسم على المنشور مباشرة. تراجع يزيل آخر خط.")}</p>
                <button
                  type="button"
                  className="post-design-link"
                  disabled={!draft.strokes.length || busy}
                  onClick={() => setDraft({ ...draft, strokes: draft.strokes.slice(0, -1) })}
                >
                  <Undo2 size={15} />
                  {t("Undo last stroke", "تراجع عن آخر ضربة")}
                </button>
              </>
            ) : (
              <>
                <label>
                  {t("Post shape", "شكل المنشور")}
                  <select value={draft.ratio} onChange={(e) => setDraft({ ...draft, ratio: e.target.value as PostArtwork["ratio"] })}>
                    {postRatios.map((ratio) => (
                      <option key={ratio} value={ratio}>
                        {ratio}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  {t("Photo zoom", "تكبير الصورة")}
                  <input type="range" min="1" max="2" step=".05" value={draft.zoom} onChange={(e) => setDraft({ ...draft, zoom: Number(e.target.value) })} />
                </label>
              </>
            )}
            {error ? (
              <p role="alert" className="workspace-chat-error">
                {error}
              </p>
            ) : null}
            {busy ? <p role="status">{t("Saving edits…", "جارٍ حفظ التعديلات…")}</p> : null}
          </form>
        ) : null}
      </div>
    </dialog>
  );
}
