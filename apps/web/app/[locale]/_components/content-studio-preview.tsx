"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { ArrowLeft, Bookmark, ChevronLeft, ChevronRight, Heart, ImagePlus, MessageCircle, MoreHorizontal, Repeat2, Send, Maximize2 } from "lucide-react";
import { MediaLightbox } from "./media-lightbox";
import type { ContentType, Locale, MediaAssetRecord } from "@markos/shared-types";

export function ContentStudioPreview({
  brandName,
  caption,
  contentType,
  locale,
  media,
  fallbackRatio = "4:5",
  presentation = "instagram"
}: {
  brandName: string;
  caption: string;
  contentType: ContentType;
  locale: Locale;
  media: Array<MediaAssetRecord | null>;
  fallbackRatio?: "1:1" | "4:5" | "9:16";
  presentation?: "canvas" | "instagram";
}) {
  const [slide, setSlide] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [failedMedia, setFailedMedia] = useState<string | null>(null);
  const [fullSize, setFullSize] = useState<string | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  function openFullSize(id: string) {
    stageRef.current?.querySelectorAll("video").forEach((video) => video.pause());
    setFullSize(id);
  }
  const selected = media[Math.min(slide, Math.max(0, media.length - 1))];
  const isStory = contentType === "STORY";
  const isVertical = isStory || contentType === "REEL";
  const username = brandName.trim() || (locale === "ar" ? "نشاطك التجاري" : "Your business");
  const fullCaption = caption;
  const longCaption = fullCaption.length > 140;
  const shownCaption = expanded || !longCaption ? fullCaption : `${fullCaption.slice(0, 137).trimEnd()}…`;

  useEffect(() => {
    setSlide(0);
    setExpanded(false);
  }, [contentType]);
  useEffect(() => setExpanded(false), [fullCaption]);

  const mediaElement =
    selected && failedMedia !== selected.id ? (
      selected.mimeType.startsWith("video/") ? (
        <video
          aria-label={selected.filename}
          controls
          muted
          playsInline
          preload="metadata"
          src={selected.publicUrl}
          onError={() => setFailedMedia(selected.id)}
        />
      ) : (
        <button
          type="button"
          className="studio-media-open"
          aria-label={locale === "ar" ? "فتح الصورة بالحجم الكامل" : "Open full-size image"}
          onClick={(event) => {
            event.currentTarget.focus({ preventScroll: true });
            openFullSize(selected.id);
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img alt={selected.filename} src={selected.publicUrl} onError={() => setFailedMedia(selected.id)} />
        </button>
      )
    ) : (
      <div className="studio-preview-placeholder">
        <ImagePlus aria-hidden="true" size={28} />
        <span>
          {selected ? (locale === "ar" ? "تعذر تحميل الوسائط" : "Media could not load") : locale === "ar" ? "ستظهر الوسائط هنا" : "Your media will appear here"}
        </span>
      </div>
    );
  const identity = (
    <>
      <span className="studio-instagram-avatar" aria-hidden="true">
        {username.slice(0, 1)}
      </span>
      <strong className="truncate">{username}</strong>
    </>
  );
  const actions = (
    <>
      <Heart />
      <MessageCircle />
      <Repeat2 />
      <Send />
      <Bookmark />
    </>
  );
  const captionElement = fullCaption ? (
    <p className="studio-instagram-caption" dir="auto">
      <strong>{username}</strong>{" "}
      <span data-testid="preview-caption" className="studio-caption-text" dir="auto">
        {shownCaption}
      </span>
      {longCaption && (
        <button type="button" onClick={() => setExpanded(!expanded)}>
          {expanded ? (locale === "ar" ? "أقل" : "less") : locale === "ar" ? "المزيد" : "more"}
        </button>
      )}
    </p>
  ) : (
    <p className="studio-instagram-caption text-white/60">{locale === "ar" ? "ستظهر معاينة النص هنا." : "Your caption will appear here."}</p>
  );

  const lightbox = fullSize ? (
    <MediaLightbox
      assets={media.filter((asset): asset is MediaAssetRecord => asset !== null)}
      initialId={fullSize}
      locale={locale}
      onClose={() => setFullSize(null)}
    />
  ) : null;
  const expandControl = selected ? (
    <button
      type="button"
      className="studio-media-expand"
      aria-label={locale === "ar" ? "فتح الوسائط بالحجم الكامل" : "Open full-size media"}
      title={locale === "ar" ? "عرض كامل" : "Full size"}
      onClick={(event) => {
        event.currentTarget.focus({ preventScroll: true });
        openFullSize(selected.id);
      }}
    >
      <Maximize2 size={18} />
    </button>
  ) : null;
  if (presentation === "canvas") {
    const fallback = (isVertical ? "9:16" : fallbackRatio).split(":").map(Number);
    const ratio = selected?.width && selected.height ? selected.width / selected.height : fallback[0]! / fallback[1]!;
    return (
      <section
        className="studio-artwork-preview"
        ref={stageRef}
        aria-label={locale === "ar" ? "معاينة المحتوى" : "Content preview"}
        data-content-type={contentType}
      >
        <div className="studio-artwork-stage" style={{ "--artwork-ratio": ratio } as CSSProperties}>
          <div className="studio-artwork-fit">{mediaElement}</div>
          {expandControl}
        </div>
        {contentType === "CAROUSEL" && media.length > 1 ? (
          <nav className="studio-artwork-slides" aria-label={locale === "ar" ? "شرائح المنشور" : "Post slides"}>
            <button
              type="button"
              aria-label={locale === "ar" ? "الشريحة السابقة" : "Previous slide"}
              disabled={slide === 0}
              onClick={() => setSlide(Math.max(0, slide - 1))}
            >
              <ChevronLeft size={18} />
            </button>
            <span dir="ltr">
              {Math.min(slide + 1, media.length)} / {media.length}
            </span>
            <button
              type="button"
              aria-label={locale === "ar" ? "الشريحة التالية" : "Next slide"}
              disabled={slide >= media.length - 1}
              onClick={() => setSlide(Math.min(media.length - 1, slide + 1))}
            >
              <ChevronRight size={18} />
            </button>
          </nav>
        ) : null}
        {!isStory && fullCaption ? (
          <div className="studio-artwork-caption" aria-label={locale === "ar" ? "نص المنشور" : "Post caption"}>
            <p dir="auto">{shownCaption}</p>
            {longCaption ? (
              <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
                {expanded ? (locale === "ar" ? "عرض أقل" : "Show less") : locale === "ar" ? "قراءة النص كاملًا" : "Read full caption"}
              </button>
            ) : null}
          </div>
        ) : null}
        {lightbox}
      </section>
    );
  }

  return (
    <div className="studio-preview-stage" ref={stageRef}>
      {expandControl}
      {lightbox}
      <article
        className={`studio-instagram ${isVertical ? "studio-instagram-vertical" : ""}`}
        aria-label={locale === "ar" ? "معاينة Instagram" : "Instagram post preview"}
        data-content-type={contentType}
      >
        {isVertical ? (
          <>
            <div className="studio-instagram-vertical-media">{mediaElement}</div>
            <header className="studio-instagram-overlay-header">
              {isStory ? (
                <>
                  <div className="studio-story-progress" aria-hidden="true">
                    <span />
                  </div>
                  <div className="studio-instagram-identity">
                    {identity}
                    <MoreHorizontal className="ms-auto" />
                  </div>
                </>
              ) : (
                <div className="flex items-center gap-3">
                  <ArrowLeft aria-hidden="true" />
                  <strong>Reels</strong>
                </div>
              )}
            </header>
            {!isStory && (
              <>
                <div className="studio-reel-actions" aria-hidden="true">
                  {actions}
                </div>
                <div className={`studio-reel-caption ${expanded ? "studio-reel-caption-expanded" : ""}`}>
                  <div className="studio-instagram-identity">{identity}</div>
                  {captionElement}
                </div>
              </>
            )}
            <div className="studio-follower-reply" aria-hidden="true">
              <span>{isStory ? (locale === "ar" ? "إرسال رسالة" : "Send message") : locale === "ar" ? "إضافة تعليق…" : "Add a comment…"}</span>
              {isStory && (
                <>
                  <Heart />
                  <Send />
                </>
              )}
            </div>
          </>
        ) : (
          <div className="studio-instagram-feed">
            <header className="studio-instagram-identity">
              {identity}
              <MoreHorizontal className="ms-auto" aria-hidden="true" />
            </header>
            <div
              className="studio-instagram-feed-media"
              style={{ aspectRatio: selected?.width && selected.height ? `${selected.width} / ${selected.height}` : fallbackRatio.replace(":", "/") }}
            >
              {mediaElement}
              {contentType === "CAROUSEL" && media.length > 1 && (
                <>
                  <span className="studio-slide-count" dir="ltr">
                    {Math.min(slide + 1, media.length)}/{media.length}
                  </span>
                  <button
                    className="studio-slide-previous"
                    aria-label={locale === "ar" ? "الشريحة السابقة" : "Previous slide"}
                    disabled={slide === 0}
                    onClick={() => setSlide(Math.max(0, slide - 1))}
                    type="button"
                  >
                    <ChevronLeft />
                  </button>
                  <button
                    className="studio-slide-next"
                    aria-label={locale === "ar" ? "الشريحة التالية" : "Next slide"}
                    disabled={slide >= media.length - 1}
                    onClick={() => setSlide(Math.min(media.length - 1, slide + 1))}
                    type="button"
                  >
                    <ChevronRight />
                  </button>
                </>
              )}
            </div>
            {contentType === "CAROUSEL" && media.length > 1 && (
              <div className="studio-slide-dots" aria-hidden="true">
                {media.map((asset, index) => (
                  <span className={index === slide ? "active" : ""} key={asset?.id ?? index} />
                ))}
              </div>
            )}
            <div className="studio-instagram-actions" aria-hidden="true">
              {actions}
            </div>
            {captionElement}
          </div>
        )}
      </article>
    </div>
  );
}
