"use client";
import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { ArrowDown, ArrowUp, Check, Plus, Trash2, Upload } from "lucide-react";
import type { MarkosApiClient } from "@markos/api-client";
import {
  blankScene,
  motionOptions,
  moveScene,
  planReel,
  reelDuration,
  reelLimit,
  savedBoard,
  type ContentRecord,
  type MotionReelOptions,
  type MediaAssetRecord,
  type ReelBoard,
  type ReelScene
} from "@markos/shared-types";
import { readPostPhoto } from "./post-design-storage";

export function MotionReelComposer({
  api,
  assets,
  item,
  previous,
  narration,
  duration,
  disabled,
  t,
  onUploaded,
  generate
}: {
  api: MarkosApiClient;
  assets: MediaAssetRecord[];
  item: ContentRecord;
  previous: MotionReelOptions | undefined;
  narration: boolean;
  duration: number;
  disabled: boolean;
  t: (en: string, ar: string) => string;
  onUploaded: (asset: MediaAssetRecord) => void;
  generate: (motion: MotionReelOptions) => Promise<void>;
}) {
  const [changes, setChanges] = useState<ReelBoard>();
  const board = changes ?? savedBoard(previous) ?? planReel(item, duration);
  const [selected, select] = useState(0);
  const index = Math.min(selected, board.scenes.length - 1);
  const scene = board.scenes[index]!;
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [preview, setPreview] = useState<{ key: string; url: string; file: File }>();
  const input = useRef<HTMLInputElement>(null);
  const available = assets.filter((asset) => asset.mimeType === "image/jpeg" && asset.sizeBytes <= 8_000_000);
  const options = motionOptions(board, duration);
  const key = JSON.stringify([options, duration]);
  const locked = disabled || !!busy;
  const current = preview?.key === key ? preview : undefined;
  const names = [t("Opening", "البداية"), t("Detail", "التفاصيل"), t("Closing", "الخاتمة")];
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview.url);
    },
    [preview]
  );
  const player = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (current && player.current) {
      player.current.scrollIntoView({ block: "center", inline: "nearest" });
      player.current.focus({ preventScroll: true });
    }
  }, [current]);
  function update(next: ReelBoard) {
    setChanges(next);
    setPreview(undefined);
    setError("");
  }
  function patch(fields: Partial<ReelScene>) {
    update({ ...board, scenes: board.scenes.map((s, i) => (i === index ? { ...s, ...fields } : s)) });
  }
  function move(to: number) {
    update(moveScene(board, index, to));
    select(to);
  }
  async function work(label: string, action: () => Promise<void>) {
    if (locked) return;
    setBusy(label);
    setError("");
    try {
      await action();
    } catch (problem) {
      if (!(problem instanceof Error && problem.name === "AbortError"))
        setError(problem instanceof Error ? problem.message : t("Please try again.", "حاول مجدداً."));
    } finally {
      setBusy("");
    }
  }
  function addImage(asset: MediaAssetRecord) {
    onUploaded(asset);
    patch({ artworkId: asset.id });
  }
  function upload(file: File) {
    void work(t("Uploading…", "جارٍ الرفع…"), async () => {
      if (file.type !== "image/jpeg" || file.size > 8_000_000) throw new Error(t("Choose a JPEG up to 8 MB.", "اختر صورة JPEG بحجم ٨ ميغابايت كحد أقصى."));
      addImage(await api.uploadMedia({ type: "IMAGE", reelSource: true, filename: file.name, mimeType: "image/jpeg", base64Data: await readPostPhoto(file) }));
    });
  }
  async function render() {
    if (!options) return;
    const { base64Data } = await api.previewMotionReel(options, reelDuration(duration));
    const file = new File([Uint8Array.from(atob(base64Data), (c) => c.charCodeAt(0))], "markos-reel.mp4", { type: "video/mp4" });
    setPreview({ key, file, url: URL.createObjectURL(file) });
  }
  return (
    <section className="motion-reel-composer" aria-label={t("Motion Reel", "ريل متحرك")}>
      <h3>
        {t("Motion Reel", "ريل متحرك")} <small>9:16 · {duration}s</small>
      </h3>
      {current ? (
        <div className="reel-player">
          <video ref={player} controls playsInline src={current.url} aria-label={t("Reel preview", "معاينة الريل")} />
          <div className="reel-row">
            <button type="button" disabled={locked} onClick={() => setPreview(undefined)}>
              {t("Edit scenes", "تعديل المشاهد")}
            </button>
            {navigator.canShare?.({ files: [current.file] }) ? (
              <button
                type="button"
                disabled={locked}
                onClick={() => void work(t("Sharing…", "جارٍ المشاركة…"), () => navigator.share({ files: [current.file] }))}
              >
                {t("Share", "مشاركة")}
              </button>
            ) : null}
            <a href={current.url} download={current.file.name}>
              {t("Download", "تنزيل")}
            </a>
          </div>
        </div>
      ) : (
        <>
          <div className="reel-strip">
            {board.scenes.map((s, i) => {
              const asset = available.find((a) => a.id === s.artworkId);
              return (
                <button key={i} type="button" aria-pressed={index === i} disabled={locked} onClick={() => select(i)}>
                  <span className={"reel-frame " + board.palette}>
                    {asset?.publicUrl ? <Image fill unoptimized src={asset.publicUrl} alt="" /> : null}
                    <span dir="auto">{s.text || (!asset ? t("Add title", "أضف عنواناً") : "")}</span>
                    {i === index ? <Check size={17} /> : null}
                  </span>
                  {i + 1} · {names[i === 1 && board.scenes.length === 2 ? 2 : i]}
                </button>
              );
            })}
            {board.scenes.length < reelLimit(duration) ? (
              <button
                type="button"
                disabled={locked}
                onClick={() => {
                  update({ ...board, scenes: [...board.scenes, blankScene()] });
                  select(board.scenes.length);
                }}
              >
                <span className="reel-frame reel-add">
                  <Plus />
                </span>
                {t("Add scene", "إضافة مشهد")}
              </button>
            ) : null}
          </div>
          <label className="studio-field">
            <span>{t("On-screen text", "النص على الشاشة")}</span>
            <textarea rows={2} dir="auto" disabled={locked} maxLength={160} value={scene.text} onChange={(e) => patch({ text: e.target.value })} />
          </label>
          <label className="studio-field">
            <span>{t("Background", "الخلفية")}</span>
            <select disabled={locked} value={scene.artworkId ?? ""} onChange={(e) => patch({ artworkId: e.target.value || null })}>
              <option value="">{t("Title card", "بطاقة عنوان")}</option>
              {available.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.filename}
                </option>
              ))}
            </select>
          </label>
          <input
            ref={input}
            hidden
            type="file"
            accept="image/jpeg"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) upload(file);
            }}
          />
          <div className="reel-row">
            <button type="button" disabled={locked} onClick={() => input.current?.click()}>
              <Upload size={16} />
              {t("Upload JPEG", "رفع صورة")}
            </button>
            <button
              type="button"
              disabled={locked || (!scene.text.trim() && !item.mediaItems[0]?.visualDirection)}
              onClick={() =>
                void work(t("Creating scene image…", "جارٍ إعداد الصورة…"), async () =>
                  addImage(await api.generateReelScene(item.id, index, scene.text, item.mediaItems[0]?.visualDirection ?? ""))
                )
              }
            >
              {t("Generate image with AI", "توليد صورة بالذكاء الاصطناعي")}
            </button>
            {board.scenes.length > 1 ? (
              <>
                <button type="button" aria-label={t("Move earlier", "تقديم المشهد")} disabled={locked || index === 0} onClick={() => move(index - 1)}>
                  <ArrowUp size={18} />
                </button>
                <button
                  type="button"
                  aria-label={t("Move later", "تأخير المشهد")}
                  disabled={locked || index === board.scenes.length - 1}
                  onClick={() => move(index + 1)}
                >
                  <ArrowDown size={18} />
                </button>
                <button
                  type="button"
                  aria-label={t("Remove scene", "حذف المشهد")}
                  disabled={locked}
                  onClick={() => {
                    update({ ...board, scenes: board.scenes.filter((_, i) => i !== index) });
                    select(Math.max(0, index - 1));
                  }}
                >
                  <Trash2 size={18} />
                </button>
              </>
            ) : null}
          </div>
          <details>
            <summary>{t("Style & sound", "النمط والصوت")}</summary>
            {(
              [
                [
                  "palette",
                  t("Title colors", "ألوان العناوين"),
                  [
                    ["lagoon", t("Lagoon", "فيروزي")],
                    ["plum", t("Plum", "أرجواني")],
                    ["earth", t("Earth", "ترابي")]
                  ]
                ],
                [
                  "transition",
                  t("Transition", "الانتقال"),
                  [
                    ["fade", t("Dissolve", "تلاشي")],
                    ["slide", t("Slide", "انزلاق")],
                    ["cut", t("Cut", "قطع")]
                  ]
                ],
                [
                  "music",
                  t("Music", "الموسيقى"),
                  [
                    ["off", t("None", "بدون")],
                    ["warm", t("Warm", "هادئة")],
                    ["bright", t("Bright", "حيوية")]
                  ]
                ],
                [
                  "voice",
                  t("Read titles aloud", "قراءة العناوين"),
                  [
                    ["off", t("Off", "بدون")],
                    ["en", "English"],
                    ["ar", "العربية"]
                  ]
                ]
              ] as const
            ).map(([property, label, choices]) =>
              (property === "voice" && !narration && board.voice === "off") ||
              (property === "transition" && board.scenes.length < 2) ||
              (property === "palette" && board.scenes.every((s) => s.artworkId)) ? null : (
                <label key={property} className="studio-field">
                  <span>{label}</span>
                  <select value={board[property]} disabled={locked} onChange={(e) => update({ ...board, [property]: e.target.value })}>
                    {choices.map(([v, l]) => (
                      <option key={v} value={v}>
                        {l}
                      </option>
                    ))}
                  </select>
                </label>
              )
            )}
          </details>
          {!options ? (
            <p>
              {board.scenes.length > reelLimit(duration)
                ? t("For three scenes, choose 8 or 12 seconds.", "اختر ٨ أو ١٢ ثانية لثلاثة مشاهد.")
                : t("Add text or a photo to each scene. Narration needs text.", "أضف نصاً أو صورة لكل مشهد. التعليق الصوتي يحتاج إلى نص.")}
            </p>
          ) : null}
        </>
      )}
      {error ? <p role="alert">{error}</p> : null}
      <button
        type="button"
        className="studio-button studio-button-primary"
        disabled={locked || !options}
        onClick={() =>
          void work(t("Preparing…", "جارٍ التجهيز…"), async () => {
            if (current && options) {
              await generate(options);
              setPreview(undefined);
            } else await render();
          })
        }
      >
        {busy || (current ? t("Use Reel in draft", "استخدام الريل في المسودة") : t("Preview Reel", "معاينة الريل"))}
      </button>
    </section>
  );
}
