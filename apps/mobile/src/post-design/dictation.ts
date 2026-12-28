import { useEffect, useRef, useState } from "react";
import { Alert } from "react-native";
import { useAppearance } from "../providers";

type Speech = typeof import("expo-speech-recognition").ExpoSpeechRecognitionModule;

export function useDictation(value: string, onChange: (next: string) => void) {
  const { locale, t } = useAppearance();
  const currentInput = useRef({ value, onChange });
  useEffect(() => {
    currentInput.current = { value, onChange };
  }, [value, onChange]);
  const [listening, listen] = useState(false);
  const session = useRef<{ close: () => void; stop: () => void } | null>(null);
  useEffect(() => () => session.current?.close(), []);
  async function toggle() {
    if (session.current) {
      session.current.stop();
      return;
    }
    let speech: Speech | undefined;
    const subs: { remove: () => void }[] = [];
    const done = () => {
      subs.forEach((s) => s.remove());
      if (session.current === current) {
        session.current = null;
        listen(false);
      }
    };
    const fail = () => {
      done();
      Alert.alert(
        t("Can’t start dictation", "تعذّر بدء الإملاء"),
        t(
          "Check microphone and speech permissions, or use your keyboard’s microphone.",
          "تحقّق من أذونات الميكروفون والإملاء أو استخدم ميكروفون لوحة المفاتيح."
        )
      );
    };
    let started = false;
    const current = {
      close: () => {
        subs.forEach((s) => s.remove());
        session.current = null;
        if (started) speech?.abort();
      },
      stop: () => {
        if (started) speech?.stop();
        else done();
      }
    };
    session.current = current;
    listen(true);
    try {
      // A previous binary or Expo Go may have no speech module. Keep typing available.
      const module: Speech = require("expo-speech-recognition").ExpoSpeechRecognitionModule;
      speech = module;
      const permission = await module.requestPermissionsAsync();
      if (session.current !== current) return;
      if (!permission.granted || !module.isRecognitionAvailable()) {
        fail();
        return;
      }
      subs.push(
        module.addListener("result", (e) => {
          const transcript = e.results[0]?.transcript.trim();
          if (session.current === current && e.isFinal && transcript)
            currentInput.current.onChange([currentInput.current.value.trimEnd(), transcript].filter(Boolean).join(" ").slice(0, 4000));
        }),
        module.addListener("end", done),
        module.addListener("error", (e) => (e.error === "aborted" ? done() : fail()))
      );
      module.start({ lang: locale === "ar" ? "ar-BH" : "en-US", interimResults: false, continuous: false });
      started = true;
    } catch {
      if (session.current === current) fail();
    }
  }
  return { listening, toggle };
}
