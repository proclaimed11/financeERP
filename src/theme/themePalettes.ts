/**
 * ==========================================================================================
 *  THEME PALETTES: the colour themes offered in Theme Settings (Green, Blue, Deep Pink, Deep Teal)
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link themePalettes}: each theme's ten shades, from palest (0) to darkest (9); shade 6 is the main colour
 *   2. {@link isPaletteId}: checks a saved choice is still a real theme
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import type { MantineColorsTuple } from '@mantine/core'

// #region Palettes

/** The id of a colour theme. */
export type PaletteId = 'green' | 'deep-blue' | 'deep-pink' | 'deep-teal'

export type ThemePalette = {
  id: PaletteId
  name: string
  description: string
  shades: MantineColorsTuple
}

export const themePalettes: ThemePalette[] = [
  {
    id: 'green',
    name: 'Green',
    description: 'The current green theme',
    shades: [
      '#effcec',
      '#dbf7d6',
      '#b7efae',
      '#8fe583',
      '#68dc58',
      '#4cd63a',
      '#39d128',
      '#2fb120',
      '#259118',
      '#1c7011',
    ],
  },
  {
    // the id stays 'deep-blue' so a saved choice still works; the shades are lighter than the original deep blue
    // (the main colour, shade 6, was #2458bd, then #2563eb, now #3b82f6: soft and light; any lighter and white text
    // on buttons would be too hard to read)
    id: 'deep-blue',
    name: 'Blue',
    description: 'A soft, light blue theme',
    shades: [
      '#f3f8ff',
      '#e6f0fe',
      '#cfe1fd',
      '#a9cafb',
      '#7cb0f8',
      '#5596f6',
      '#3b82f6',
      '#2f6fe0',
      '#285cc0',
      '#1e4596',
    ],
  },
  {
    id: 'deep-pink',
    name: 'Deep Pink',
    description: 'A deep pink theme',
    shades: [
      '#fce8f1',
      '#f9d1e3',
      '#f2a6c8',
      '#eb79ac',
      '#e44d90',
      '#d72e78',
      '#bb2164',
      '#971a50',
      '#73143d',
      '#4f0e2a',
    ],
  },
  {
    id: 'deep-teal',
    name: 'Deep Teal',
    description: 'A deep teal theme',
    shades: [
      '#e6f4f1',
      '#cce9e4',
      '#a3d9d1',
      '#73c4b9',
      '#49ae9f',
      '#269688',
      '#0f766e',
      '#0d645d',
      '#0a514c',
      '#073e3a',
    ],
  },
]

// #endregion

// #region Checks

/** True when a saved value is one of the themes above. */
export function isPaletteId(value: string | null): value is PaletteId {
  return themePalettes.some((palette) => palette.id === value)
}

// #endregion
