# Design tokens: Tap a Day

Starting values, not final. Milestone M1 verifies contrast and adjusts foregrounds.

## Tone
Calm, warm, private. Quiet surfaces, soft corners, no loud badges, no red error states for missed days, no guilt copy ("You missed...", "Don't break your streak"). Copy style: short, gentle, second person. Example empty state: "Nothing here yet. Add a few words?"

## Brand and surfaces
| Token | Light | Dark |
|---|---|---|
| background | #FBF8F3 | #121110 |
| surface | #FFFFFF | #1C1A18 |
| surfaceVariant | #F1ECE4 | #262321 |
| onSurface (text) | #1E1B18 | #F2EEE8 |
| onSurfaceMuted | #6B645C | #A39B91 |
| outline | #DDD6CB | #3A3632 |
| primary | #3E7C74 | #6FD0C0 |
| onPrimary | #FFFFFF | #0E1F1C |
| danger (destructive only) | #B3402F | #E07A6A |

## Mood palette (8 moods, color-code the calendar)
| Mood | Light fill | Dark fill | Glyph |
|---|---|---|---|
| Happy | #F6C453 | #E0AE3C | smile |
| Calm | #7CBFCF | #5AA3B4 | wave |
| Excited | #F28B5B | #E0703F | spark |
| Grateful | #8DC48A | #6FAE6C | leaf |
| Tired | #A4A8BC | #868AA0 | moon |
| Sad | #6A8CC0 | #5675AB | drop |
| Anxious | #AE92CF | #9577BA | swirl |
| Loved | #EC7B97 | #D9627F | heart |

Rules:
- Foreground on a mood fill is chosen per mood to pass 4.5:1 (dark text on light fills like Happy, Calm, Grateful; white where it passes). Verify with a script; do not assume.
- A mood is always shown as color + glyph (and label in Day page, Story, Search filter).
- Mood colors are used for: calendar day cells, mood chips, weekly mood bar chart, Year in Review top mood. Nowhere else.

## Heat-map ramp (Year view: darker = more items that day)
Single teal hue, 5 levels, independent of mood colors.
| Level | Items that day | Light | Dark |
|---|---|---|---|
| 0 | 0 | #EEF0F2 | #1F2326 |
| 1 | 1 | #CDE6E1 | #1F4A44 |
| 2 | 2-3 | #9BD0C6 | #2A6F66 |
| 3 | 4-6 | #5DB3A5 | #3C9A8C |
| 4 | 7+ | #2E8B7E | #6FD0C0 |

Cell: rounded 3dp square, 2dp gap, weeks as columns and weekdays as rows, horizontally scrollable on small screens. Tap opens that Day page. Long press shows date + item count. Include a legend (Less to More) and a text alternative per cell for screen readers ("12 March, 3 items").

## Calendar (month view) day-cell states
| State | Visual |
|---|---|
| Empty | number only, onSurface |
| Has memory | circle filled with mood color + number, small mood glyph under number |
| Highlight of the day | small star at top-right |
| Shared day (V2) | small two-person dot at bottom-right |
| Today | 2dp primary ring |
| Selected | primary-tinted background |
| Future | number at 40% opacity; tap allowed only for Time Capsule entry (V3) |
| Capsule date (V3) | small lock glyph |
Cell tap target at least 44dp. Month header shows the month name and a mood-count strip.

## Typography
- UI: Inter (bundled with expo-font, no network loading).
- Memory story and Year in Review reading text: Lora (serif), 17 body, 1.6 line height.
- Scale (size/line height): displayL 32/40, headline 24/32, title 18/26, body 16/24, label 13/18.
- Support text scaling up to 200% without clipping; no fixed-height text containers.

## Spacing, shape, elevation, motion
- Spacing scale: 4, 8, 12, 16, 24, 32, 48. Screen horizontal padding 20.
- Radii: small 8, medium 14, large 24 (bottom sheets), full for dots and chips.
- Elevation: prefer 1dp outlines; shadows only on bottom sheets and the FAB.
- Motion: 180-240ms ease-out; no bouncing; streak celebration is a soft fade + glyph pulse of at most 400ms. Reduced motion: instant state change.

## Component specs
- Add (+) button: 56dp FAB, primary fill, bottom-right of Home, opens the Add sheet.
- Add sheet: bottom sheet with large tappable tiles (Write, Photo, Voice; Video and Tag people when available), reachable one-handed.
- Mood selector: horizontal scrollable row of 8 MoodChips, single select, glyph + label.
- Voice recorder: 88dp press-and-hold circle, live waveform above it, timer, limit shown as a thin progress arc.
- MemoryCard: cover photo if any, date, title, mood dot, first 2 lines of text.
- ContributorBadge (V2): name + a per-person color from a separate 6-color people palette distinct from the mood hues.
- Streak pill: "5 days" in neutral surface color; on a gap show "Welcome back", never zero or red.
- Empty and error states: icon + one line + one action.

## Accessibility baseline
- Contrast AA for all text and for the heat-map legend and glyphs.
- Touch targets at least 48dp (44dp for calendar cells with 8dp spacing).
- Semantic labels on calendar cells ("12 March, Happy, 2 items"), heat-map cells and icon buttons.
- Haptics: a light tap on save only.
