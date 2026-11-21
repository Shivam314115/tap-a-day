# Screens (37)

Phase = first version that ships it. Every screen needs loading, empty, error and offline states, light/dark mode and 2.0x text scale. "Nav" lists where it links to. See `docs/diagrams/03-navigation.md`.

## A. Getting started (4)
| # | Screen | Phase | Purpose | Key elements | Nav |
|---|---|---|---|---|---|
| 1 | Welcome | V1 | Warm, simple start | Tagline, Get started, Log in | Sign up |
| 2 | Sign up | V1 | Email, phone or Google login (managed auth) | Email/phone OTP, Google button | Interests |
| 3 | Your interests | V1 | Multi-select to personalize daily prompts | Chips: Trips, Our love story, Family, My journey, Daily life, Goals, Friends, Milestones | App lock |
| 4 | App lock | V1 | Mandatory PIN or fingerprint setup from day one | Set PIN, confirm, enable biometrics; cannot skip | Home |

## B. Capturing a day (9)
| # | Screen | Phase | Purpose | Key elements | Nav |
|---|---|---|---|---|---|
| 5 | Home | V1 | Daily entry point | Greeting, date, daily prompt, gentle streak, recent memories, + button | Add sheet, Day page, Settings |
| 6 | Add sheet | V1 | Quick modal | Tiles: Write, Photo, Video (V3), Voice, Tag people (V2) | Write, Photos, Voice, Video, Tag |
| 7 | Write | V1 | Write a day | Mood selector (8), text editor (bold, bullets, headings), optional title, autosave draft, Highlight toggle | Day page |
| 8 | Day page | V1 | Everything saved for one date | Mood, place, text, photos, voice, tagged people | Photos, Voice, Place, Story |
| 9 | Photos | V1 | Day gallery | Camera or gallery upload, captions, automatic compression | Day page |
| 10 | Video | V3 | Preview, trim, add | Trim tool; Free up to 1 minute; secure streaming | Day page |
| 11 | Voice note | V1 | Record a spoken memory | Press-and-talk, live waveform, playback; Free up to 3 minutes | Day page |
| 12 | Tag people | V2 | Who was there | Pick contacts or invite someone new | Invite |
| 13 | Place | V1 | Where | Auto-detected on a map, editable or typed | Day page |

Mood is a component, not a screen: 8 moods (Happy, Calm, Excited, Grateful, Tired, Sad, Anxious, Loved) that color the calendar.

## C. Reliving a day (7)
| # | Screen | Phase | Purpose | Key elements | Nav |
|---|---|---|---|---|---|
| 14 | Calendar (month) | V1 | Browse days | Days with memories marked and colored by mood; tap opens Day page | Day page |
| 15 | Year view | V1 | Annual heat-map | Darker = more memories that day; legend; tap a cell | Day page |
| 16 | Memory story | V1 | Clean reading view | Photo, date, place, text, voice playback, people, mood | Day page |
| 17 | Search and jump to date | V1 | Find memories | Keyword, date or year, place, person (V2), mood | Day page |
| 18 | On this day | V2 | Gentle flashback | Notification showing memories from past years | Memory story |
| 19 | Home widget | V2 | Past memory on the home screen | Native widget (Android first) | Memory story |
| 20 | Weekly recap | V2 | Weekly summary | Memory count, trips, voice notes, mood bar chart, starred highlights | Day page |

## D. Sharing and circles (6)
| # | Screen | Phase | Purpose | Key elements | Nav |
|---|---|---|---|---|---|
| 21 | Invite | V2 | Invite people | Tag on a day or trip, Can add / Can view, link or QR | Shared memory |
| 22 | Invitation | V2 | Accept or decline | Nothing visible until accepted; decline is silent | Shared memory |
| 23 | Shared memory | V2 | Many views of one day | Each contributor's photos, notes, voice labeled with name and color | Day page |
| 24 | Circles | V2 | Private groups | Create/manage groups (Us two, College gang, Family) | Circle prompt |
| 25 | Circle prompt | V2 | Weekly question | Everyone adds a response | Circles |
| 26 | Privacy | V2 | Who sees what | Only me, Selected people, Private group, App lock (PIN) | Settings |

## E. Keepsakes (8)
| # | Screen | Phase | Purpose | Key elements | Nav |
|---|---|---|---|---|---|
| 27 | Trips | V2 | Group days into trips, festivals, semesters, years | Cover photo, list | Trip timeline |
| 28 | Trip timeline | V2 | Day-by-day story | Ordered days | Day page |
| 29 | Book builder | V3 | Make a book | Pick trip or year; cover; layout Classic / Modern / Scrapbook; voice notes become QR codes | Book preview |
| 30 | Book preview | V3 | Preview | PDF or printed hardcover/softcover | Order |
| 31 | Order | V3 | Checkout | Delivery address, phone number | Confirmation |
| 32 | Time capsule | V3 | Letter to future you | Letter + photos or voice, sealed until a date | Capsule opened |
| 33 | Capsule opened | V3 | Read on the date | Unlock notification, option to write a reply | Time capsule |
| 34 | Year in review | V3 | Annual December recap | Memories saved, trips, voice notes, top mood; one-tap generate book | Book builder |

## F. Account (3)
| # | Screen | Phase | Purpose | Key elements | Nav |
|---|---|---|---|---|---|
| 35 | Settings | V1 | Simple and clear | Profile, Notifications, Privacy and lock, Backup and export, My plan, Help and feedback | Sub-screens |
| 36 | Backup and export | V1 | Data always yours | Cloud backup status, storage usage bar, manual backup, always-free "Export everything (ZIP / PDF)" | Settings |
| 37 | Plans | V3 | Choose a tier | Free, Plus, Family with example prices | Settings |

V1 builds screens 1-9, 11, 13-17, 35, 36 (Video, Tag people and Plans are deferred; Plans can show a read-only Free summary in Settings). Share-related screens may be stubbed only if the developer asks.
