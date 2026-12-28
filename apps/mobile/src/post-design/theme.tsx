import { postAssets } from "./assets";
import React, { useEffect, useRef } from "react";
import { Animated, Easing, StyleSheet, Image, View, type TextProps } from "react-native";
import Svg, { Defs, RadialGradient, Rect, Stop } from "react-native-svg";
import { useMotionAllowed } from "../motion";
import { useAppearance } from "../providers";
import { Txt } from "../ui";
import { postFlowLight, usePostFlowTheme } from "./palette";
export { postFlowLight, usePostFlowTheme } from "./palette";

// Figma tracking is a percentage of the type size. React Native takes logical pixels.
const postType = {
  message: { fontSize: 14, lineHeight: 20, letterSpacing: 0.42 },
  question: { fontSize: 16, lineHeight: 24, letterSpacing: 0.16 },
  caption: { fontSize: 12, lineHeight: 16, letterSpacing: 0.36 },
  button: { fontSize: 12, lineHeight: 16, letterSpacing: 0.12 },
  timestamp: { fontSize: 14, lineHeight: 16, letterSpacing: 0.07 }
} as const;

export function PostText({
  style,
  children,
  variant,
  typography,
  ...props
}: React.ComponentProps<typeof Txt> & TextProps & { typography?: keyof typeof postType }) {
  const palette = usePostFlowTheme();
  const { rtl } = useAppearance();
  const arabic = rtl || (typeof children === "string" && /[\u0600-\u06ff]/.test(children));
  const medium = typography ? typography === "timestamp" || typography === "button" : variant === "heading" || variant === "label";
  const fontFamily = variant === "title" ? "Roboto_600SemiBold" : medium ? "Roboto_500Medium" : "Roboto_400Regular";
  return (
    <Txt
      variant={variant ?? "body"}
      {...props}
      style={[{ color: props.muted ? palette.muted : palette.ink }, typography && postType[typography], arabic ? { letterSpacing: 0 } : { fontFamily }, style]}
    >
      {children}
    </Txt>
  );
}

export function WelcomeGlow() {
  const { mode } = useAppearance();
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 390 760">
        <Defs>
          <RadialGradient id="chat-welcome-aqua" cx="14%" cy="100%" rx="86%" ry="55%">
            <Stop offset="0" stopColor={postFlowLight.cyan} stopOpacity={mode === "light" ? 0.17 : 0.11} />
            <Stop offset="1" stopColor={postFlowLight.cyan} stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="chat-welcome-sun" cx="100%" cy="100%" rx="77%" ry="53%">
            <Stop offset="0" stopColor={postFlowLight.yellow} stopOpacity={mode === "light" ? 0.12 : 0.08} />
            <Stop offset="1" stopColor={postFlowLight.yellow} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect width="390" height="760" fill="url(#chat-welcome-sun)" />
        <Rect width="390" height="760" fill="url(#chat-welcome-aqua)" />
      </Svg>
    </View>
  );
}

export function PostMascot() {
  const allowed = useMotionAllowed();
  const phase = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!allowed) {
      phase.setValue(0);
      return;
    }
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(phase, { toValue: 1, duration: 1900, easing: Easing.inOut(Easing.sin), useNativeDriver: true, isInteraction: false }),
        Animated.timing(phase, { toValue: 0, duration: 1900, easing: Easing.inOut(Easing.sin), useNativeDriver: true, isInteraction: false })
      ])
    );
    animation.start();
    return () => animation.stop();
  }, [allowed, phase]);
  return (
    <Animated.View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={{
        width: "100%",
        maxWidth: 342,
        aspectRatio: 342 / 219,
        transform: [{ translateY: phase.interpolate({ inputRange: [0, 1], outputRange: [0, -9] }) }]
      }}
    >
      {(
        [
          [postAssets.halo_a, 31, 4],
          [postAssets.halo_b, 109, -14],
          [postAssets.halo_c, 99, 52],
          [postAssets.flower, 93, 39]
        ] as const
      ).map(([source, x, y], i) => (
        <Image
          key={i}
          source={source}
          resizeMode="contain"
          style={{
            position: "absolute",
            left: ((x / 342) * 100 + "%") as `${number}%`,
            top: ((y / 219) * 100 + "%") as `${number}%`,
            width: (((i === 3 ? 155 : 184) / 342) * 100 + "%") as `${number}%`,
            height: (((i === 3 ? 140 : 184) / 219) * 100 + "%") as `${number}%`
          }}
        />
      ))}
      <Animated.View
        style={{
          position: "absolute",
          flexDirection: "row",
          justifyContent: "space-between",
          top: "43.4%",
          left: "45.5%",
          width: "10%",
          height: "10%",
          transform: [{ scaleY: phase.interpolate({ inputRange: [0, 0.84, 0.93, 1], outputRange: [1, 1, 0.18, 1] }) }]
        }}
      >
        <View style={{ width: "26.5%", height: "100%", borderRadius: 100, backgroundColor: "#428691" }} />
        <View style={{ width: "26.5%", height: "100%", borderRadius: 100, backgroundColor: "#428691" }} />
      </Animated.View>
    </Animated.View>
  );
}
