/**
 * Instrument Sans (SIL Open Font License), bundled with the app.
 *
 * Served from our own origin instead of fonts.gstatic.com: no visitor IPs go
 * to Google (GDPR), and the font can't silently fall back to a system font
 * when the Google request is slow or blocked.
 */

export const INSTRUMENT_SANS_SOURCES = {
  InstrumentSans_400Regular: require('../../assets/fonts/InstrumentSans_400Regular.ttf'),
  InstrumentSans_500Medium: require('../../assets/fonts/InstrumentSans_500Medium.ttf'),
  InstrumentSans_600SemiBold: require('../../assets/fonts/InstrumentSans_600SemiBold.ttf'),
  InstrumentSans_700Bold: require('../../assets/fonts/InstrumentSans_700Bold.ttf'),
} as const;
