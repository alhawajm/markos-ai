import React from "react";
import { useEvent } from "expo";
import { useFocusEffect } from "expo-router";
import { VideoView, useVideoPlayer } from "expo-video";
import { useWindowDimensions, View } from "react-native";
import { useAppearance } from "../providers";
import { Button, Notice } from "../ui";

export function ReelPlayer({ uri }: { uri: string }) {
  const player = useVideoPlayer(uri);
  const { height } = useWindowDimensions();
  const { t } = useAppearance();
  const { status } = useEvent(player, "statusChange", { status: player.status });
  useFocusEffect(
    React.useCallback(
      () => () => {
        player.pause();
      },
      [player]
    )
  );
  return (
    <View style={{ gap: 8 }}>
      <View
        style={{
          alignSelf: "center",
          width: "100%",
          maxWidth: (height * 0.51 * 9) / 16,
          aspectRatio: 9 / 16,
          borderRadius: 18,
          overflow: "hidden",
          backgroundColor: "#161616"
        }}
      >
        <VideoView player={player} nativeControls contentFit="contain" style={{ width: "100%", height: "100%" }} />
      </View>
      {status === "error" ? (
        <>
          <Notice error>{t("Couldn’t play this Reel.", "تعذر تشغيل الريل.")}</Notice>
          <Button secondary label={t("Retry playback", "إعادة التشغيل")} onPress={() => void player.replaceAsync(uri).catch(() => {})} />
        </>
      ) : null}
    </View>
  );
}
