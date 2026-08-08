/**
 * Instrument Sans loaded at runtime from Google Fonts (gstatic).
 * Avoids bundling large font packages when disk is constrained.
 */

export const INSTRUMENT_SANS_SOURCES = {
  InstrumentSans_400Regular: {
    uri: 'https://fonts.gstatic.com/s/instrumentsans/v4/pximypc9vsFDm051Uf6KVwgkfoSxQ0GsQv8ToedPibnr-yp2JGEJOH9npSTF-Qf1.ttf',
  },
  InstrumentSans_500Medium: {
    uri: 'https://fonts.gstatic.com/s/instrumentsans/v4/pximypc9vsFDm051Uf6KVwgkfoSxQ0GsQv8ToedPibnr-yp2JGEJOH9npST3-Qf1.ttf',
  },
  InstrumentSans_600SemiBold: {
    uri: 'https://fonts.gstatic.com/s/instrumentsans/v4/pximypc9vsFDm051Uf6KVwgkfoSxQ0GsQv8ToedPibnr-yp2JGEJOH9npSQb_gf1.ttf',
  },
  InstrumentSans_700Bold: {
    uri: 'https://fonts.gstatic.com/s/instrumentsans/v4/pximypc9vsFDm051Uf6KVwgkfoSxQ0GsQv8ToedPibnr-yp2JGEJOH9npSQi_gf1.ttf',
  },
} as const;
