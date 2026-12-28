"use client";
import { useEffect, useRef, useState } from "react";
import type { Locale } from "@markos/shared-types";

type SpeechInput = {
  lang: string;
  onresult: (event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
  onerror: () => void;
  onend: () => void;
  start: () => void;
  stop: () => void;
  abort: () => void;
};
type RecognitionApi = new () => SpeechInput;

/** Dictation only updates a draft. The owner always chooses when to send. */
export function usePostDictation(locale: Locale, onResult: (text: string) => void, onError: (message: string) => void) {
  const receive = useRef(onResult);
  useEffect(() => {
    receive.current = onResult;
  }, [onResult]);
  const mic = useRef<SpeechInput | null>(null);
  const [listening, setListening] = useState(false);
  useEffect(
    () => () => {
      const old = mic.current;
      mic.current = null;
      old?.abort();
    },
    []
  );
  function toggle() {
    if (mic.current) {
      mic.current.stop();
      return;
    }
    const host = window as Window & { SpeechRecognition?: RecognitionApi; webkitSpeechRecognition?: RecognitionApi };
    const Api = host.SpeechRecognition ?? host.webkitSpeechRecognition;
    const fail = () =>
      onError(
        locale === "ar"
          ? "تعذّر الإملاء. اسمح باستخدام الميكروفون أو استخدم لوحة المفاتيح."
          : "Dictation unavailable. Allow microphone access or use keyboard dictation."
      );
    if (!Api) {
      fail();
      return;
    }
    try {
      const speech = new Api();
      mic.current = speech;
      speech.lang = locale === "ar" ? "ar-BH" : "en-US";
      speech.onresult = (e) => {
        if (mic.current === speech) {
          const line = e.results[0]?.[0]?.transcript?.trim();
          if (line) receive.current(line);
        }
      };
      speech.onend = () => {
        if (mic.current === speech) {
          mic.current = null;
          setListening(false);
        }
      };
      speech.onerror = () => {
        if (mic.current === speech) {
          speech.onend();
          fail();
        }
      };
      onError("");
      speech.start();
      setListening(true);
    } catch {
      mic.current = null;
      setListening(false);
      fail();
    }
  }
  return { listening, toggle };
}
