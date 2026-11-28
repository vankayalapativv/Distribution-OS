import Constants from "expo-constants";
export { readUpdateReleaseInfo, type UpdateReleaseInfo } from "./update-release-info";

/** Base native app version from app.json (tied to runtimeVersion via the
 *  appVersion policy). Only changes with a new APK. Shown in the in-app Settings
 *  footer — so the footer always matches the installed build and can't drift the
 *  way a hand-bumped OTA label did. The update-download screen still reads the
 *  INCOMING bundle's `expo.extra.otaBuild` label separately (see
 *  update-release-info); that is a different concern from the footer. */
export const APP_VERSION = Constants.expoConfig?.version ?? "0.0.1";
