import React, { useEffect, useRef, useState } from "react";
import { Image, Keyboard, Modal, Pressable, ScrollView, TextInput, View, useWindowDimensions, type GestureResponderEvent } from "react-native";
import { ArrowUp, Check, Scan, Minus, Pencil, Plus, RotateCcw, MessageCircleMore, X, type LucideIcon } from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Polyline } from "react-native-svg";
import { editedPostCopy, postTextRegions, type PostArtwork } from "@markos/shared-types";
import { Button, Field, Notice } from "../ui";
import { useAppearance } from "../providers";
import { RatioChoices } from "./choices";
import { postRatiosByValue } from "./model";
import { postFlowLight, PostText } from "./theme";

export function PostEditor({
  initial,
  caption: initialCaption,
  preview,
  uri,
  busy,
  error,
  onClose,
  onSave
}: {
  initial: PostArtwork;
  caption: string;
  uri: string;
  preview: (artwork: PostArtwork) => Promise<{ base64Data: string }>;
  busy: boolean;
  error: string;
  onClose: () => void;
  onSave: (artwork: PostArtwork, caption: string) => void;
}) {
  const { t, rtl } = useAppearance();
  const { width, height } = useWindowDimensions();
  const [artwork, setArtwork] = useState(initial);
  const [caption, setCaption] = useState(initialCaption);
  const [captionOpen, setCaptionOpen] = useState(false);
  const scroll = useRef<ScrollView>(null);
  const [tool, setTool] = useState<"text" | "markup" | "resize" | null>(null);
  const [layer, setLayer] = useState<"title" | "detail">("title");
  const [pendingStroke, setPendingStroke] = useState<PostArtwork["strokes"][number]>([]);
  const stroke = useRef<PostArtwork["strokes"][number]>([]);
  const imageRatio = postRatiosByValue[artwork.ratio];
  const size = Math.min(width - 48, height * 0.54 * imageRatio, 460);
  const frameHeight = size / imageRatio;
  const regions = postTextRegions(artwork);
  useEffect(() => {
    if (tool !== "text") return;
    const subscription = Keyboard.addListener("keyboardDidShow", () => scroll.current?.scrollToEnd({ animated: true }));
    return () => subscription.remove();
  }, [tool]);
  const [live, setLive] = useState<{ url: string; layers: PostArtwork }>();
  const [previewState, setPreviewState] = useState<"loading" | "failed" | "ready">("ready");
  const renderer = useRef(preview);
  useEffect(() => {
    renderer.current = preview;
  }, [preview]);
  useEffect(() => {
    const next = artwork;
    if (!next || next === initial) return;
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
  }, [artwork, initial]);
  function point(event: GestureResponderEvent) {
    return {
      x: Math.max(0, Math.min(1, event.nativeEvent.locationX / size)),
      y: Math.max(0, Math.min(1, event.nativeEvent.locationY / frameHeight))
    };
  }
  function finishStroke() {
    const finished = stroke.current;
    stroke.current = [];
    setPendingStroke([]);
    if (finished.length > 1) setArtwork((old) => ({ ...old, strokes: [...old.strokes, finished] }));
  }
  function icon(Icon: LucideIcon, label: string, onPress: () => void, checked = false) {
    return (
      <Pressable
        key={label}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ selected: checked, disabled: busy }}
        disabled={busy}
        onPress={onPress}
        style={{ alignItems: "center", minWidth: 56, gap: 7 }}
      >
        <View
          style={{
            width: 56,
            height: 56,
            borderRadius: 28,
            backgroundColor: checked ? postFlowLight.editSelection : "#F7F8FA",
            alignItems: "center",
            justifyContent: "center"
          }}
        >
          <Icon size={24} strokeWidth={1.6} color="#202428" />
        </View>
        <PostText variant="meta" style={{ color: "#FFFFFF", textAlign: "center" }}>
          {label}
        </PostText>
      </Pressable>
    );
  }
  return (
    <Modal
      visible
      animationType="fade"
      onRequestClose={() => {
        if (!busy) onClose();
      }}
    >
      <SafeAreaView style={{ flex: 1, backgroundColor: "#202020" }}>
        <ScrollView
          ref={scroll}
          automaticallyAdjustKeyboardInsets
          keyboardShouldPersistTaps="handled"
          scrollEnabled={tool !== "markup"}
          contentContainerStyle={{ padding: 24, gap: 20, alignSelf: "center", width: "100%", maxWidth: 520 }}
        >
          <View style={{ flexDirection: rtl ? "row-reverse" : "row", justifyContent: "space-between", alignItems: "center" }}>
            <View>
              <PostText variant="heading" style={{ color: "white", fontSize: 32, lineHeight: 42, marginBottom: 6 }}>
                {t("Edit post", "تعديل المنشور")}
              </PostText>
              <PostText variant="meta" style={{ color: "#C6C6C8" }}>
                {artwork.ratio} {artwork.ratio === "1:1" ? t("Square", "مربّع") : artwork.ratio === "4:5" ? t("Portrait", "عمودي") : t("Tall", "طولي")}
              </PostText>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel={t("Close", "إغلاق")} hitSlop={14} disabled={busy} onPress={onClose}>
              <X size={22} color="#eee" />
            </Pressable>
          </View>
          {previewState !== "ready" ? (
            <PostText variant="meta" style={{ color: "#fff" }}>
              {previewState === "loading"
                ? t("Updating preview…", "تحديث المعاينة…")
                : t("Preview couldn’t refresh. Try saving again.", "تعذر تحديث المعاينة. حاول الحفظ مجدداً.")}
            </PostText>
          ) : null}
          <View style={{ borderRadius: 24, overflow: "hidden", alignSelf: "center", width: size, height: frameHeight, backgroundColor: "#101618" }}>
            <Image source={{ uri: live?.url ?? uri }} style={{ width: "100%", height: "100%" }} resizeMode="cover" />
            {tool === "text" || !tool ? (
              <View
                style={{
                  position: "absolute",
                  top: regions.top * frameHeight,
                  left: "8%",
                  right: "8%",
                  height: regions.height * frameHeight,
                  gap: 2
                }}
              >
                {(["title", "detail"] as const).map((key) => (
                  <Pressable
                    key={key}
                    accessibilityRole="button"
                    accessibilityLabel={key === "title" ? t("Select headline", "اختر العنوان") : t("Select details", "اختر التفاصيل")}
                    accessibilityState={{ selected: layer === key }}
                    hitSlop={3}
                    onPress={() => {
                      setTool("text");
                      setLayer(key);
                    }}
                    style={{
                      flex: key === "title" ? regions.title : 1 - regions.title,
                      borderWidth: 1,
                      borderStyle: "dashed",
                      borderColor: layer === key ? postFlowLight.editSelection : "#ffffff88",
                      borderRadius: 3
                    }}
                  />
                ))}
              </View>
            ) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("Apply edits", "تطبيق التعديلات")}
              disabled={busy}
              onPress={() => onSave(tool === "text" ? { ...artwork, [layer]: editedPostCopy(artwork[layer]) } : artwork, caption)}
              style={{
                position: "absolute",
                zIndex: 2,
                top: 12,
                right: 12,
                backgroundColor: "#eef8f9",
                width: 40,
                height: 40,
                borderRadius: 11,
                alignItems: "center",
                justifyContent: "center",
                opacity: busy ? 0.5 : 1
              }}
            >
              <Check size={22} color="#202020" />
            </Pressable>
            {tool === "markup" ? (
              <View
                style={{ position: "absolute", inset: 0 }}
                accessibilityLabel={t("Draw on artwork", "ارسم على التصميم")}
                onStartShouldSetResponder={() => !busy && artwork.strokes.length < 16}
                onResponderGrant={(e) => {
                  stroke.current = [point(e)];
                  setPendingStroke(stroke.current);
                }}
                onResponderMove={(e) => {
                  if (stroke.current.length >= 250) return;
                  stroke.current = [...stroke.current, point(e)];
                  setPendingStroke(stroke.current);
                }}
                onResponderRelease={finishStroke}
                onResponderTerminate={finishStroke}
              >
                <View pointerEvents="none" style={{ position: "absolute", inset: 0 }}>
                  <Svg width="100%" height="100%" viewBox={`0 0 ${size} ${frameHeight}`}>
                    {[...artwork.strokes.slice(live?.layers.strokes.length ?? initial.strokes.length), pendingStroke].map((line, index) =>
                      line.length > 1 ? (
                        <Polyline
                          key={index}
                          points={line.map((p) => `${p.x * size},${p.y * frameHeight}`).join(" ")}
                          stroke={artwork.accent ?? postFlowLight.editSelection}
                          strokeWidth="3"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          fill="none"
                        />
                      ) : null
                    )}
                  </Svg>
                </View>
              </View>
            ) : null}
          </View>
          {tool !== "text" ? (
            <View style={{ flexDirection: rtl ? "row-reverse" : "row", justifyContent: "space-around", flexWrap: "wrap", gap: 4 }}>
              {icon(MessageCircleMore, t("Edit box", "تعديل النص"), () => setTool("text"))}
              {icon(Minus, t("Remove", "إزالة"), () => {
                if (tool === "markup") setArtwork((old) => ({ ...old, strokes: old.strokes.slice(0, -1) }));
                else {
                  setTool("text");
                  setArtwork((old) => ({ ...old, [layer]: "" }));
                }
              })}
              {icon(Pencil, t("Markup", "رسم"), () => setTool(tool === "markup" ? null : "markup"), tool === "markup")}
              {icon(Scan, t("Resize", "تغيير المقاس"), () => setTool(tool === "resize" ? null : "resize"), tool === "resize")}
            </View>
          ) : (
            <>
              <View style={{ flexDirection: rtl ? "row-reverse" : "row", gap: 10, alignItems: "center" }}>
                <TextInput
                  key={layer}
                  autoFocus
                  selectTextOnFocus
                  multiline
                  maxLength={layer === "title" ? 100 : 190}
                  editable={!busy}
                  accessibilityLabel={layer === "title" ? t("Artwork title", "عنوان التصميم") : t("Artwork details", "تفاصيل التصميم")}
                  placeholder={layer === "title" ? t("Edit headline", "تعديل العنوان") : t("Edit details", "تعديل التفاصيل")}
                  placeholderTextColor="#636363"
                  value={artwork[layer]}
                  onChangeText={(value) => setArtwork((old) => ({ ...old, [layer]: value }))}
                  onFocus={() => scroll.current?.scrollToEnd({ animated: true })}
                  style={{
                    backgroundColor: "#F7F8FA",
                    borderRadius: 32,
                    paddingHorizontal: 20,
                    minHeight: 58,
                    maxHeight: 114,
                    flex: 1,
                    color: "#303B43",
                    fontSize: 16,
                    textAlign: rtl ? "right" : "left"
                  }}
                />
                <Pressable
                  accessibilityRole="button"
                  disabled={busy}
                  accessibilityLabel={t("Apply text", "تطبيق النص")}
                  onPress={() => {
                    const text = editedPostCopy(artwork[layer]);
                    if (text !== artwork[layer]) setArtwork({ ...artwork, [layer]: text });
                    setTool(null);
                    setCaptionOpen(false);
                    scroll.current?.scrollTo({ y: 0 });
                  }}
                  style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: "#06739D", alignItems: "center", justifyContent: "center" }}
                >
                  <ArrowUp color="white" />
                </Pressable>
              </View>
              <Pressable accessibilityRole="button" onPress={() => setCaptionOpen(!captionOpen)}>
                <PostText variant="meta" style={{ color: "white" }}>
                  {t("Instagram caption", "وصف إنستغرام")}
                </PostText>
              </Pressable>
              {captionOpen ? (
                <Field label={t("Instagram caption", "وصف إنستغرام")} value={caption} maxLength={2200} multiline editable={!busy} onChangeText={setCaption} />
              ) : null}
            </>
          )}
          {tool === "resize" ? (
            <>
              <RatioChoices value={artwork.ratio} onSelect={(ratio) => setArtwork((old) => ({ ...old, ratio }))} />
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12, justifyContent: "center" }}>
                {icon(Minus, t("Zoom out", "تصغير"), () => setArtwork((old) => ({ ...old, zoom: Math.max(1, old.zoom - 0.1) })))}
                <PostText style={{ color: "white" }}>{Math.round(artwork.zoom * 100)}%</PostText>
                {icon(Plus, t("Zoom in", "تكبير"), () => setArtwork((old) => ({ ...old, zoom: Math.min(2, old.zoom + 0.1) })))}
              </View>
            </>
          ) : null}
          {tool === "markup" ? (
            <Button
              secondary
              icon={RotateCcw}
              disabled={busy || !artwork.strokes.length}
              label={t("Undo last mark", "تراجع عن آخر رسم")}
              onPress={() => setArtwork((old) => ({ ...old, strokes: old.strokes.slice(0, -1) }))}
            />
          ) : null}
          {error ? <Notice error>{error}</Notice> : null}
          {busy ? <PostText style={{ color: "white" }}>{t("Saving…", "جارٍ الحفظ…")}</PostText> : null}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}
