import React from "react";
import { View } from "react-native";
import { readingBlocks } from "@markos/shared-types";
import { PostText } from "./post-design/theme";

export function ResultCopy({ copy, compact = false }: { copy: string; compact?: boolean }) {
  return (
    <View style={{ gap: 12 }}>
      {readingBlocks(copy).map(({ heading, text }, i) => (
        <View key={i} style={{ gap: 4 }}>
          {heading ? (
            <PostText variant="label" selectable style={{ fontSize: 16, lineHeight: 22 }}>
              {heading}
            </PostText>
          ) : null}
          {text ? (
            <PostText selectable style={{ fontSize: compact ? 14 : 15, lineHeight: compact ? 21 : 23 }}>
              {text}
            </PostText>
          ) : null}
        </View>
      ))}
    </View>
  );
}
