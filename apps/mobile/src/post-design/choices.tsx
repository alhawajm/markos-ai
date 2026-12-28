import { postAssets } from "./assets";
import React, { useState } from "react";
import { Image, Pressable, View, type ImageSourcePropType } from "react-native";
import {
  postFonts,
  postRatios,
  postDirections,
  layoutForTemplate,
  type DesignContext,
  type PostLayout,
  recommendPostTemplates,
  type PostFont,
  type PostRatio,
  type PostStyle
} from "@markos/shared-types";
import { useAppearance } from "../providers";
import { PostText, usePostFlowTheme } from "./theme";
import { postRatiosByValue } from "./model";

export const styleColors: Record<PostStyle, [string, string]> = {
  editorial: ["#30372F", "#77AFC0"],
  soft: ["#FC705D", "#F5F8E3"],
  hybrid: ["#DBE8E5", "#0C2428"]
};
const styleAssets: Record<PostStyle, ImageSourcePropType> = {
  editorial: postAssets.editorial,
  soft: postAssets.soft,
  hybrid: postAssets.hybrid
};

function Choice<T extends string>({
  value,
  label,
  current,
  onSelect,
  kind,
  children
}: {
  value: T;
  label: string;
  current: T | undefined;
  onSelect: (v: T) => void;
  kind: "ratio" | "swatch";
  children: React.ReactNode;
}) {
  const theme = usePostFlowTheme();
  const selected = value === current;
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ checked: selected }}
      onPress={() => onSelect(value)}
      style={{
        gap: 8,
        minHeight: 80,
        flex: 1,
        minWidth: 0
      }}
    >
      <View style={{ backgroundColor: theme.canvas, borderRadius: 14, overflow: "hidden", height: 112, justifyContent: "center", alignItems: "center" }}>
        {children}
        <Image source={selected ? postAssets.checked : postAssets.empty} style={{ position: "absolute", top: 6, right: 6, width: 22, height: 22 }} />
      </View>
      <PostText variant="meta" typography="caption" style={{ textAlign: "center", color: theme.optionInk }}>
        {label}
      </PostText>
    </Pressable>
  );
}

export function Picker({
  children,
  title,
  refresh,
  label,
  onConfirm,
  disabled,
  confirmed = false
}: {
  children: React.ReactNode;
  title: string;
  refresh: () => void;
  label: string;
  onConfirm: () => void;
  disabled: boolean;
  confirmed?: boolean;
}) {
  const { t, rtl } = useAppearance();
  const theme = usePostFlowTheme();
  return (
    <View style={{ gap: 12, width: "100%", maxWidth: 318, alignSelf: "center" }}>
      <View style={{ flexDirection: rtl ? "row-reverse" : "row", alignItems: "center", justifyContent: "space-between" }}>
        <PostText typography="question" style={{ flex: 1 }}>
          {title}
        </PostText>
        <Pressable hitSlop={10} accessibilityRole="button" accessibilityLabel={t("Refresh", "تحديث") + " · " + title} onPress={refresh}>
          <Image source={postAssets.refresh} style={{ width: 24, height: 24, tintColor: theme.title }} />
        </Pressable>
      </View>
      {children}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={confirmed ? t("Confirmed", "تم التأكيد") : label}
        accessibilityState={{ disabled }}
        hitSlop={6}
        disabled={disabled}
        onPress={onConfirm}
        style={({ pressed }) => ({
          backgroundColor: pressed ? "#057397" : "#089CC9",
          minHeight: 32,
          justifyContent: "center",
          alignItems: "center",
          borderRadius: 18,
          opacity: disabled ? 0.54 : 1
        })}
      >
        <PostText variant="label" typography="button" style={{ color: "#FDFDFD" }}>
          {confirmed ? t("Confirmed", "تم التأكيد") : label}
        </PostText>
      </Pressable>
    </View>
  );
}

function LayoutExample({
  name,
  accent,
  layout,
  source,
  title,
  close = false
}: {
  title?: string;
  close?: boolean;
  name: string;
  accent: string;
  layout: PostLayout;
  source?: ImageSourcePropType;
}) {
  return (
    <View style={{ width: "100%", height: "100%", backgroundColor: accent, justifyContent: layout === "banner" ? "flex-start" : "flex-end", padding: 6 }}>
      {source ? (
        <Image
          source={source}
          resizeMode="cover"
          style={{ position: "absolute", inset: 0, width: "100%", height: "100%", transform: [{ scale: close ? 1.25 : 1 }] }}
        />
      ) : null}
      <View
        style={{
          marginTop: layout === "banner" && !title ? 28 : 0,
          borderRadius: layout === "float" ? 7 : 0,
          backgroundColor: layout === "float" ? "#12161CDD" : "#1118",
          gap: 4,
          padding: 5,
          alignItems: layout === "float" ? "center" : "flex-start"
        }}
      >
        <View style={{ width: 18, height: 3, backgroundColor: accent }} />
        <PostText numberOfLines={1} style={{ fontSize: 10, lineHeight: 12, color: "white" }}>
          {name}
        </PostText>
        {title ? (
          <PostText variant="label" numberOfLines={2} style={{ fontSize: 12, lineHeight: 15, color: "white" }}>
            {title}
          </PostText>
        ) : (
          <View style={{ width: "68%", height: 2, backgroundColor: "#ffffffb0" }} />
        )}
      </View>
    </View>
  );
}
export function StyleChoices({
  value,
  onSelect,
  context,
  brief,
  photo,
  template,
  page = 0
}: {
  template?: string | undefined;
  value: PostStyle | undefined;
  onSelect: (v: PostStyle, layout: PostLayout) => void;
  context: DesignContext;
  brief: string;
  photo: string | null;
  page?: number | undefined;
}) {
  const { rtl, t } = useAppearance();
  return (
    <View accessibilityRole="radiogroup" style={{ flexDirection: rtl ? "row-reverse" : "row", gap: 8 }}>
      {postDirections(brief, context, page, template).map(({ style, layout, en, ar }) => (
        <Choice key={style + page} value={style} current={value} label={t(en, ar)} onSelect={() => onSelect(style, layout)} kind="swatch">
          <LayoutExample
            close={page % 2 === 1 && layout === "edge"}
            layout={layout}
            name={context.name}
            accent={context.accent ?? styleColors[style][1]}
            source={photo ? { uri: photo } : styleAssets[style]}
          />
        </Choice>
      ))}
    </View>
  );
}
export function FontChoices({ value, onSelect }: { value: PostFont | undefined; onSelect: (v: PostFont) => void }) {
  const { rtl, t } = useAppearance();
  const names = { regular: t("Regular", "عادي"), bold: t("Bold", "عريض"), compact: t("Compact", "مضغوط") };
  const theme = usePostFlowTheme();
  return (
    <View accessibilityRole="radiogroup" style={{ flexDirection: rtl ? "row-reverse" : "row", gap: 6 }}>
      {postFonts.map((font) => (
        <Choice key={font} value={font} label={names[font]} current={value} onSelect={onSelect} kind="swatch">
          <View style={{ width: "100%", height: 112, backgroundColor: theme.canvas, alignItems: "center", justifyContent: "center" }}>
            <PostText
              style={{
                color: theme.title,
                lineHeight: 36,
                fontFamily: font === "bold" ? "IBMPlexSansArabic_600SemiBold" : "IBMPlexSansArabic_400Regular",
                fontSize: font === "compact" ? 22 : 26
              }}
            >
              مرحباً
            </PostText>
          </View>
        </Choice>
      ))}
    </View>
  );
}

export function RatioChoices({ value, onSelect }: { value: PostRatio | undefined; onSelect: (v: PostRatio) => void }) {
  const { rtl, t } = useAppearance();
  const theme = usePostFlowTheme();
  const names = { "1:1": t("Square", "مربّع"), "4:5": t("Portrait", "عمودي"), "3:4": t("Tall", "طولي") };
  return (
    <View accessibilityRole="radiogroup" style={{ flexDirection: rtl ? "row-reverse" : "row", gap: 6 }}>
      {postRatios.map((ratio) => (
        <Choice key={ratio} value={ratio} label={names[ratio]} current={value} onSelect={onSelect} kind="ratio">
          <View style={{ width: 27, aspectRatio: postRatiosByValue[ratio], borderWidth: 1, borderColor: theme.selection, marginTop: 15, marginBottom: 8 }} />
          <PostText variant="meta">{ratio}</PostText>
        </Choice>
      ))}
    </View>
  );
}

export function TemplateChoices({
  brief,
  context,
  onSelect,
  photo
}: {
  photo?: string | null;
  brief: string;
  context: DesignContext;
  onSelect: (id: string, style: PostStyle) => void;
}) {
  const { t, rtl } = useAppearance();
  const [page, setPage] = useState(0);
  const theme = usePostFlowTheme();
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: rtl ? "row-reverse" : "row", gap: 8 }}>
        {recommendPostTemplates(brief, 3, context, page).map((template) => (
          <Pressable
            key={template.id}
            accessibilityLabel={t(template.en, template.ar)}
            accessibilityRole="button"
            onPress={() => onSelect(template.id, template.style)}
            style={{ flex: 1, gap: 7, padding: 7, borderRadius: 10, backgroundColor: theme.canvas }}
          >
            <View style={{ height: 102, borderRadius: 12, overflow: "hidden" }}>
              <LayoutExample
                name={context.name}
                title={t(template.en, template.ar)}
                accent={context.accent ?? styleColors[template.style][1]}
                layout={layoutForTemplate(template.id)}
                source={photo ? { uri: photo } : styleAssets[template.style]}
              />
            </View>
            <PostText variant="meta" typography="caption">
              {t(template.en, template.ar)}
            </PostText>
          </Pressable>
        ))}
      </View>
      <Pressable hitSlop={6} accessibilityRole="button" onPress={() => setPage(page + 1)}>
        <PostText style={{ textAlign: "center", fontSize: 14 }}>{t("More templates", "قوالب أخرى")}</PostText>
      </Pressable>
    </View>
  );
}
