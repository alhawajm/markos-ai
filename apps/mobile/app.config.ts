import type { ExpoConfig } from "expo/config";
import { version } from "./package.json";

const config: ExpoConfig = {
  name: "MARKOS",
  slug: "markos",
  owner: "mo4180",
  version,
  icon: "./assets/icon.png",
  scheme: "markos",
  updates: { url: "https://u.expo.dev/35017b4c-b19f-41ff-a16d-d5dee210f016" },
  runtimeVersion: { policy: "appVersion" },
  orientation: "default",
  userInterfaceStyle: "automatic",
  ios: {
    supportsTablet: true,
    bundleIdentifier: "com.markos.mobile",
    config: { usesNonExemptEncryption: false },
    infoPlist: {
      NSPhotoLibraryUsageDescription: "Choose a photo from your library to use in a MARKOS post, such as a product image for a campaign."
    }
  },
  android: {
    package: "com.markos.mobile",
    googleServicesFile: process.env.GOOGLE_SERVICES_JSON ?? "./google-services.json",
    allowBackup: false,
    softwareKeyboardLayoutMode: "resize",
    adaptiveIcon: { foregroundImage: "./assets/adaptive-icon.png", backgroundColor: "#d88fa3" }
  },
  plugins: [
    "expo-router",
    "expo-secure-store",
    "expo-font",
    "expo-video",
    [
      "expo-speech-recognition",
      {
        microphonePermission: "Use your microphone when you choose to dictate a message to MARKOS.",
        speechRecognitionPermission: "Turn your speech into an editable MARKOS message before you send it."
      }
    ],
    "expo-notifications",
    ["expo-localization", { supportsRTL: true, supportedLocales: ["en", "ar"] }],
    "expo-status-bar",
    ["expo-splash-screen", { image: "./assets/splash.png", imageWidth: 160, backgroundColor: "#f0fafa", dark: { backgroundColor: "#262326" } }],
    "@react-native-community/datetimepicker"
  ],
  experiments: { typedRoutes: true },
  extra: { appStage: "private-beta", eas: { projectId: "35017b4c-b19f-41ff-a16d-d5dee210f016" } }
};

export default config;
