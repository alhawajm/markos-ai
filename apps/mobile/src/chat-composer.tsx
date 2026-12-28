import { postAssets } from "./post-design/assets";
import React, { useEffect, useState } from "react";
import { ScrollView, Image, Pressable, TextInput, View } from "react-native";
import { X, Plus, Send, RotateCcw } from "lucide-react-native";
import { useAppearance } from "./providers";
import { useDictation } from "./post-design/dictation";
import { InkPulse } from "./motion";
import { usePostFlowTheme } from "./post-design/palette";

const minimumHeight = 44,
  maximumHeight = 136;
/** One bounded input surface; the conversation keeps the rest of the screen. */
export function ChatComposer({
  value,
  onChange,
  onSend,
  editable = true,
  disabled = false,
  busy = false,
  retry = false,
  inputRef,
  postFlow = false,
  attachments,
  onAttach
}: {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  editable?: boolean;
  disabled?: boolean;
  busy?: boolean;
  retry?: boolean;
  inputRef?: React.Ref<TextInput>;
  postFlow?: boolean;
  attachments?: { uri: string; remove: () => void }[];
  onAttach?: (() => void) | undefined;
}) {
  const { colors, t, locale } = useAppearance(),
    rtl = locale === "ar";
  const [height, setHeight] = useState(minimumHeight),
    [focused, setFocused] = useState(false);
  useEffect(() => {
    if (!value) setHeight(minimumHeight);
  }, [value]);
  const { listening, toggle } = useDictation(value, onChange);
  const blocked = disabled || busy || listening;
  const palette = usePostFlowTheme();
  const Icon = retry ? RotateCcw : Send;
  const expanded = postFlow && !!attachments?.length;

  const attach = onAttach ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t("Attach a photo", "إرفاق صورة")}
      disabled={!editable || busy || listening}
      onPress={onAttach}
      style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}
    >
      {postFlow ? <Image source={postAssets.plus} style={{ width: 19, height: 19, tintColor: palette.ink }} /> : <Plus size={19} color={palette.ink} />}
    </Pressable>
  ) : null;
  return (
    <View
      style={{
        flexDirection: rtl ? "row-reverse" : "row",
        alignItems: "flex-end",
        ...(postFlow ? { paddingHorizontal: 6, paddingVertical: 1, flexWrap: "wrap", boxShadow: "0px 0px 16px #00000014" } : {}),
        ...(expanded ? { marginHorizontal: -12, paddingHorizontal: 16, paddingVertical: 12 } : {}),
        gap: postFlow ? 0 : 4,
        ...(!postFlow ? { padding: 4 } : {}),
        borderWidth: 1,
        borderColor: focused ? (postFlow ? palette.selection : colors.focus) : postFlow ? palette.canvas : colors.borderStrong,
        borderRadius: 26,
        backgroundColor: postFlow ? palette.canvas + (expanded ? "ED" : "BA") : colors.surface
      }}
    >
      {attachments?.length ? (
        <ScrollView
          horizontal
          keyboardShouldPersistTaps="handled"
          showsHorizontalScrollIndicator={false}
          style={{ width: "100%", marginBottom: 5 }}
          contentContainerStyle={{ gap: 8, paddingTop: 4, flexDirection: rtl ? "row-reverse" : "row" }}
        >
          {attachments.map((attachment, index) => (
            <View key={attachment.uri}>
              <Image
                source={{ uri: attachment.uri }}
                accessibilityLabel={t("Attached photo", "الصورة المرفقة")}
                style={{ width: 112, height: 112, borderRadius: 23 }}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t("Remove attachment", "إزالة المرفق") + (attachments.length === 1 ? "" : " " + (index + 1))}
                onPress={attachment.remove}
                disabled={!editable || busy || listening}
                hitSlop={10}
                style={{
                  position: "absolute",
                  right: 10,
                  top: 10,
                  backgroundColor: "#1119",
                  borderColor: "white",
                  borderWidth: 0.7,
                  borderRadius: 14,
                  padding: 2
                }}
              >
                <X size={16} color="white" />
              </Pressable>
            </View>
          ))}
        </ScrollView>
      ) : null}
      {!expanded ? attach : null}
      <TextInput
        ref={inputRef}
        accessibilityLabel={t("Message MARKOS", "راسل ماركوس")}
        value={value}
        onChangeText={onChange}
        editable={editable && !busy && !listening}
        multiline
        maxLength={4000}
        scrollEnabled={height >= maximumHeight}
        placeholder={listening ? t("Listening…", "أستمع…") : postFlow ? t("Ask MARKOS anything", "اسأل ماركوس") : t("Message MARKOS…", "راسل ماركوس…")}
        placeholderTextColor={postFlow ? palette.muted : colors.muted}
        selectionColor={colors.primary}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onContentSizeChange={(event) => {
          const next = event.nativeEvent.contentSize.height;
          if (Number.isFinite(next)) setHeight(Math.min(maximumHeight, Math.max(minimumHeight, Math.ceil(next))));
        }}
        style={{
          ...(expanded ? { width: "100%" as const, flexBasis: "100%" as const } : { flex: 1 }),
          minWidth: 0,
          height,
          minHeight: minimumHeight,
          maxHeight: maximumHeight,
          paddingHorizontal: postFlow && onAttach ? 0 : 12,
          paddingVertical: 10,
          borderWidth: 0,
          color: colors.text,
          fontSize: expanded ? 14 : 16,
          lineHeight: 24,
          includeFontPadding: false,
          fontFamily: rtl || /[\u0600-\u06ff]/.test(value) ? "IBMPlexSansArabic_400Regular" : postFlow ? "Roboto_400Regular" : "IBMPlexSans_400Regular",
          textAlign: rtl ? "right" : "left",
          writingDirection: rtl ? "rtl" : "auto",
          textAlignVertical: "top"
        }}
      />
      {expanded ? attach : null}
      {postFlow ? (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: listening }}
          disabled={!editable || busy}
          accessibilityLabel={listening ? t("Stop dictation", "إيقاف الإملاء") : t("Dictate message", "إملاء الرسالة")}
          onPress={() => void toggle()}
          style={{
            height: 44,
            width: 44,
            alignItems: "center",
            justifyContent: "center",
            borderRadius: 22,
            backgroundColor: listening ? "#c9404422" : "transparent",
            ...(expanded ? { marginLeft: rtl ? 0 : "auto", marginRight: rtl ? "auto" : 0 } : {})
          }}
        >
          <Image source={postAssets.mic} style={{ width: 15, height: 24, tintColor: listening ? "#c94044" : palette.ink }} />
        </Pressable>
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={retry ? t("Retry saved message", "إعادة إرسال الرسالة المحفوظة") : t("Send", "إرسال")}
        accessibilityState={{ disabled: blocked, busy }}
        disabled={blocked}
        onPress={() => {
          if (!blocked) onSend();
        }}
        style={({ pressed }) => ({
          width: 44,
          height: 44,
          borderRadius: 22,
          alignItems: "center",
          justifyContent: "center",
          opacity: postFlow && blocked && !busy ? 0.45 : 1,
          backgroundColor: postFlow ? "transparent" : blocked && !busy ? colors.surfaceMuted : pressed ? colors.buttonActive : colors.primary
        })}
      >
        {postFlow && !busy && !retry ? (
          <View style={{ width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center", backgroundColor: "#089CC9" }}>
            <Image source={postAssets.send} style={{ width: 20, height: 20, tintColor: "white" }} />
          </View>
        ) : busy ? (
          <InkPulse size={20} color={postFlow ? palette.ink : colors.onPrimary} />
        ) : (
          <Icon size={20} strokeWidth={1.8} color={postFlow ? palette.ink : blocked ? colors.muted : colors.onPrimary} />
        )}
      </Pressable>
    </View>
  );
}
