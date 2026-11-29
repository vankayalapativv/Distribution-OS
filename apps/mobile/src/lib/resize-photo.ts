import { Image } from "react-native";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";

/**
 * Downscale a picked photo to at most `maxWidth` (proportional) so a full-res
 * camera shot isn't uploaded whole — e.g. an expense-claim receipt, which skips
 * the stamp pipeline that already caps other field photos. 1600px keeps receipt
 * text legible while cutting the upload by a lot on slow field networks.
 *
 * Never upscales (a smaller image is returned untouched) and fails OPEN: any
 * error returns the original uri, so a resize hiccup never blocks the upload.
 */
export async function downscalePhoto(uri: string, maxWidth = 1600): Promise<string> {
  try {
    const width = await new Promise<number>((resolve) =>
      Image.getSize(
        uri,
        (w) => resolve(w),
        () => resolve(0),
      ),
    );
    if (!width || width <= maxWidth) return uri; // unknown size or already small
    const ref = await ImageManipulator.manipulate(uri).resize({ width: maxWidth }).renderAsync();
    const out = await ref.saveAsync({ compress: 0.7, format: SaveFormat.JPEG });
    return out.uri;
  } catch {
    return uri;
  }
}
