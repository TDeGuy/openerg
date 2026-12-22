import type { FontFace } from './theme';

/** One file per weight: Android fakes a bold if fontWeight is set on a custom font, so pick a family instead. */
export const FONT_FILES: Record<FontFace, number> = {
  'Sofia-Display': require('@expo-google-fonts/sofia-sans-extra-condensed/800ExtraBold/SofiaSansExtraCondensed_800ExtraBold.ttf'),
  'Sofia-Regular': require('@expo-google-fonts/sofia-sans-semi-condensed/400Regular/SofiaSansSemiCondensed_400Regular.ttf'),
  'Sofia-SemiBold': require('@expo-google-fonts/sofia-sans-semi-condensed/600SemiBold/SofiaSansSemiCondensed_600SemiBold.ttf'),
  'Sofia-Bold': require('@expo-google-fonts/sofia-sans-semi-condensed/700Bold/SofiaSansSemiCondensed_700Bold.ttf'),
};
