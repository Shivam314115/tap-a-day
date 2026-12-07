<!-- Historical Source: original product document converted from .docx. Note: Final implementation uses React Native + Expo SDK 58 (local-first SQLite + tapaday_media/, Paper Notebook UI, JSON export, optional future Paid Cloud Sync Tier). See AGENTS.md & docs/ARCHITECTURE.md for current technical decisions. -->

**Our Memory App**

**The app, in detail**

*Every screen, every feature, how it earns, and how we build a community around it*

*Tap a day. Relive it.*

Written from the heart, for the friends I want to build this with.

**From: \[Om Gour\], CA Finalist and Dreamer**

Contact: +91 9630490739

Mail: ommgour14@gmail.com

\| November 2026

# 2. The app on one page

**\[App name we will decide later\] is a private memory calendar.** Every date is a doorway. Tap it and you step back into that day: what you wrote, the photos and videos, your voice, the people who were there. And when a day belonged to more than one person, everyone who was there can add their side of the same day.

| **Pillar**                     | **What it means**                                                                                                                                   |
|--------------------------------|-----------------------------------------------------------------------------------------------------------------------------------------------------|
| Capture                        | Save a day in under a minute: a few lines, a photo, a video, or just talk and record your voice. Add mood, place and the people who were there.     |
| Relive                         | Open any date on the calendar, see a year as a colourful heat-map, search by person or place, and get a gentle “On this day” nudge from past years. |
| Share, only with who was there | Tag friends, family or your partner. They accept, and the same day fills up with many points of view. Nothing is public. No likes, no followers.    |
| Keep forever                   | Group days into trips, turn a trip or a year into a printed memory book, write letters to your future self, and always export everything.           |

## What this app is not

- Not a social network. No public feed, no follower counts, no pressure to perform.

- Not just a photo gallery. The story, the feeling and the people matter as much as the picture.

- Not an ad-filled free app. Your memories are never used to show you ads and never sold.

## Who it is for

Couples who want to keep their story, travellers who want a proper trip diary, families who want to preserve voices and stories, students who want to capture their whole journey, and anyone who loves to journal or to tell about their day. We start with couples and travellers, because they have the strongest reason to record and the strongest reason to invite others.

> **Our golden rule:** private by default. Nothing is shared unless you choose. Your memories are yours, and you can export or delete them any time.

# 3. A user's journey, from first tap to first book

A good app is a good relationship. Here is how we want a person to fall in love with it, step by step.

[Diagram: journey diagram]

| **Moment**                    | **What happens, and what we want them to feel**                                                                                                                                      |
|-------------------------------|--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| Day 0: Welcome                | A warm welcome, sign-up in under a minute, a question: “What would you like to remember?” (trips, our love story, family, my journey...). Set a PIN. They feel: safe and understood. |
| Day 1: First memory           | The home screen asks “What made you smile today?”. They write two lines and add one photo. It takes under a minute. They feel: that was easy, and it already feels precious.         |
| Week 1: Habit                 | Gentle reminders once a day at a time they choose. A calm streak that never shames. They feel: this is my little evening ritual.                                                     |
| Month 1: First sharing        | They tag a partner or friend in a trip. The friend gets an invite and adds their photos. They feel: wow, now it is OUR day.                                                          |
| Month 3: First “On this day”  | A notification: “1 year ago today you were in Hampi.” They open it, smile, and show someone. They feel: nostalgia and gratitude.                                                     |
| Month 6 to 12: First keepsake | They make a memory book of a trip or the year. It arrives at their door. They feel: love, and they gift one to someone.                                                              |

# 4. Screen by screen: how the app will look

These are idea pictures, drawn to show what each screen does. Final colours, words and buttons we will design together. There are 37 screens here, grouped by what the user is doing.

## A. Getting started

- **Welcome**: Warm and simple start
- **Sign up**: Email, phone or Google
- **Your interests**: Personalises prompts
- **App lock**: PIN or fingerprint from day one

## B. Capturing a day

- **Home**: Today's prompt, streak, recent
- **Add sheet**: Write, photo, video, voice, tag
- **Write**: Mood, text, highlight toggle
- **Day page**: Everything about one day
- **Photos**: That day's gallery
- **Video**: Preview, trim and add
- **Voice note**: Record a spoken memory
- **Tag people**: Who was there?
- **Place**: Auto-detected, editable

## C. Reliving a day

- **Calendar**: Days with memories are marked
- **Year view**: A heat-map of your year
- **Memory story**: Photo, text, voice, people
- **Search**: By date, place, person, mood
- **On this day**: A gentle reminder
- **Home widget**: A memory on your home screen
- **Weekly recap**: Your moods and moments

## D. Sharing with the people who were there

- **Invite**: Choose who can add or view
- **Invitation**: Accept to join the day
- **Shared memory**: Many views of one day
- **Circles**: Private groups of people
- **Circle prompt**: A weekly question for the group
- **Privacy**: You decide who sees what

## E. Keepsakes

- **Trips**: Group days into trips
- **Trip timeline**: A day-by-day story
- **Book builder**: Cover, style, voice QR codes
- **Book preview**: As PDF or printed
- **Order**: Delivered to your door
- **Time capsule**: A letter to future you
- **Capsule opened**: Read it on the chosen date
- **Year in review**: Your year in numbers

## F. Account

- **Settings**: Simple and clear
- **Backup and export**: Your data, always yours
- **Plans**: Free, Plus and Family (example prices)

# 5. The features, in detail

## 5.1 The Day page: everything inside one day

| **Part**         | **How it works**                                                                                                 | **Free vs Plus (example)**                           |
|------------------|------------------------------------------------------------------------------------------------------------------|------------------------------------------------------|
| Text             | Write freely. Simple formatting: bold, bullets, headings. Optional title for the day. Auto-saves as a draft.     | Unlimited on both                                    |
| Mood             | Pick from 8 moods (Happy, Calm, Excited, Grateful, Tired, Sad, Anxious, Loved). Colours the day on the calendar. | Both                                                 |
| Highlight        | Star the best moment of the day. These feed the weekly recap and the year-in-review.                             | Both                                                 |
| Photos           | Add from the gallery or camera, with captions. Photos are compressed to save space but stay sharp.               | Free: up to 1 GB total. Plus: much more              |
| Video            | Short clips with trim. Stored securely and streamed when you open the day.                                       | Free: 1 min clips. Plus: longer                      |
| Voice notes      | Press and talk. Waveform playback. Later: automatic text transcript so voice becomes searchable.                 | Free: 3 min per note. Plus: longer, plus transcripts |
| People           | Tag people who were there. Tagged people can be invited to add their side.                                       | Both                                                 |
| Place            | Auto-detected, editable, or typed. Powers “memories in Goa”.                                                     | Both                                                 |
| Weather and date | Date is the anchor. Weather can be added automatically for texture later.                                        | Later                                                |

## 5.2 Calendar and finding memories

- **Month view:** days with memories are marked, coloured by mood. Tap a day to open it.

- **Year view:** a heat-map. Darker means more memories. It is motivating to watch the year fill with colour.

- **Jump to date:** type a date or pick a year to travel back instantly.

- **Search:** by words, person, place, mood or date range. Voice transcripts will be searchable too.

- **On this day:** a gentle notification and a home-screen widget showing what happened on this date in past years.

- **Weekly recap:** a short summary of your week: number of memories, moods, a highlight. No pressure, just a hug.

## 5.3 Shared memories: our biggest difference

Most journal apps are single-person. Ours lets everyone who was at an event add their own side of the same day. A couple's trip, a friend group's trek, a family wedding: one day, many views.

[Diagram: sharing diagram]

| **Step**       | **What happens**                                                                                                                                          |
|----------------|-----------------------------------------------------------------------------------------------------------------------------------------------------------|
| 1\. Invite     | The owner tags people on a day or a trip and chooses Can add or Can view for each. People can also be invited by link or QR code.                         |
| 2\. Accept     | The invited person gets a notification. Nothing is visible to them until they accept. Declining is silent and polite.                                     |
| 3\. Contribute | Each contributor's photos, notes and voice are labelled with their name and colour. You can always see whose memory is whose.                             |
| 4\. Protect    | Contributors can delete only their own additions. The owner can remove a person. Anyone can leave a shared memory and take their own additions with them. |
| 5\. Keep       | Everyone can include the shared day in their own memory book and can export it.                                                                           |

## 5.4 Memory Circles: small private groups

A Circle is a small private group: “Us two”, “College gang”, “Family”. Each circle gets a weekly prompt (for example “Our first day in college. Add one line.”) and everyone's lines appear together. Circles turn the app from a diary into a living, shared ritual, without any public feed.

## 5.5 Keepsakes: where memories become gifts

| **Keepsake**           | **How it works**                                                                                                                                                                                                                                 |
|------------------------|--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| Trips and collections  | Group days into a trip, a festival, a semester, or a year. Each gets a timeline view and its own cover photo.                                                                                                                                    |
| Memory book            | Pick a trip or a year, choose cover and style (Classic, Modern, Scrapbook), and we lay it out. Download a PDF or order a printed copy. Voice notes become QR codes printed on the page, so you can scan and hear the voice from the book itself. |
| Time capsule           | Write a letter to your future self, your partner or a friend, with photos or a voice note. It stays sealed until the date you choose, then arrives with a notification.                                                                          |
| Year in review         | Every December: your year in numbers and colour, with the highlights you starred. One tap to turn it into a memory book.                                                                                                                         |
| Legacy contact (later) | Choose a trusted person who can access chosen memories in the future, so stories are never lost. Handled with great care and consent.                                                                                                            |

## 5.6 Privacy and safety: the heart of trust

| **Promise**          | **How we keep it**                                                                                                                                           |
|----------------------|--------------------------------------------------------------------------------------------------------------------------------------------------------------|
| Private by default   | Every memory starts as Only me. Sharing is always an explicit choice, per memory or per circle.                                                              |
| Locked               | PIN or fingerprint app lock, set during onboarding.                                                                                                          |
| Protected data       | Data is encrypted in transit and at rest using standard cloud security. Database rules ensure users can only reach their own and explicitly shared memories. |
| Never sold, no ads   | We never sell data and never show ads inside memories. Our income comes from subscriptions and keepsakes.                                                    |
| Your data, your exit | Export everything (ZIP and PDF) at any time, even on the free plan. Delete your account and data any time.                                                   |
| No public exposure   | No public profiles, no public comments, no follower counts.                                                                                                  |

## 5.7 Our notification promise

At most one gentle notification a day, at a time you choose, and you can switch each type off. Reminders encourage, they never nag or guilt. Sample: “What made you smile today?”, “1 year ago today you were in Goa”, “Riya added photos to Goa Trip 2026”.

## 5.8 What we store, and where

| **Data**                                   | **Where it lives (simple view)**                                                 |
|--------------------------------------------|----------------------------------------------------------------------------------|
| Text, dates, moods, tags, who can see what | A cloud database (for example Firebase or Supabase), with strict rules per user. |
| Photos, videos, voice notes                | Cloud file storage, compressed, with links that only work for allowed people.    |
| Login details                              | A managed login service, so we never handle raw passwords ourselves.             |
| Backups and exports                        | Automatic cloud backup, plus the user's own export as ZIP and PDF.               |

# 6. Making it a habit, gently

The hardest part of any journal app is not building it. It is getting people to come back on day 8, day 30, day 300. We want them to return because it feels good, not because they feel guilty.

[Diagram: habit diagram]

- **Make it tiny.** Capture should take 30 seconds. A single line and a photo is a complete memory.

- **Make it easy.** Voice notes for lazy evenings. Prompts for blank-page days. Home-screen widget and quick-add button.

- **Make it rewarding.** The year heat-map, “On this day”, weekly recaps and year-in-review turn effort into emotion.

- **Make it kind.** A streak that celebrates without shaming. Missing a day never resets your love for the app.

- **Make it social, safely.** Circle prompts and shared memories give a reason to open the app that is bigger than just oneself.

> **The real secret:** the app becomes more valuable every single day it is used. After a year, nobody wants to leave a place that holds their year.

# 7. Ways this app can earn

My CA brain insists on this: an idea is only a dream until it can pay for itself. The good news is that memories are one of the few things people happily pay to protect and to gift. We never charge for access to your own memories, and export is always free. We earn from convenience, keepsakes and celebration.

[Diagram: revenue diagram]

| **Revenue stream**           | **What it is**                                                                                                                                                          | **Example price (to test)**           |
|------------------------------|-------------------------------------------------------------------------------------------------------------------------------------------------------------------------|---------------------------------------|
| Memory Plus subscription     | More storage, longer videos and voice notes, transcripts, unlimited shared memories, memory-book discounts.                                                             | Rs 99 per month or Rs 799 per year    |
| Family plan                  | Up to 5 people share storage and a family vault. Great for parents, grandparents and kids.                                                                              | Rs 199 per month or Rs 1,499 per year |
| Printed memory books         | Hardcover or softcover books of a trip or year, with voice QR codes. High emotional value, good margin.                                                                 | Rs 799 to Rs 1,999 per book           |
| Gifting                      | Gift a memory book, a year of Plus, or a pre-filled “Our Story” book to a partner or parent. Peak seasons: anniversaries, Valentine's Day, Diwali, birthdays, New Year. | Same as above, as gift cards          |
| Event packs                  | A wedding, reunion or trip where guests add photos via QR code into one shared memory, then get a book.                                                                 | Rs 999 to Rs 4,999 per event          |
| Voice-story books            | An interview mode for grandparents with guided questions (“Tell me about your childhood”). Becomes a printed story book with QR voice.                                  | Rs 1,499 to Rs 2,999 per book         |
| Prints, calendars, frames    | Photo calendars, framed prints and cards made from favourite memories, printed on demand.                                                                               | Rs 299 to Rs 1,499 per item           |
| Partnerships                 | Print labs, photographers, wedding planners and gifting brands: referral commissions or white-label books. Never ads inside memories.                                   | Commission or fixed fee               |
| Schools and colleges (later) | Farewell and yearbook memory books for batches, clubs and alumni groups.                                                                                                | Per batch, per book                   |
| Early supporters             | A small number of Founding Members get Plus at a special price for life, which also funds the start.                                                                    | One-time payment                      |

## CA corner: a simple unit-economics check

Please treat these as placeholders to be replaced with real quotes from cloud, payment and printing partners. The point is to know our numbers before we spend a single rupee.

| **Monthly example (1,000 registered users)** | **Amount** | **Assumption**                   |
|----------------------------------------------|------------|----------------------------------|
| Paying Plus users                            | 50         | 5% convert (to be tested)        |
| Gross collections (50 x Rs 99)               | Rs 4,950   | Price includes GST               |
| Less GST                                     | Rs 755     | Assumed 18%, to be confirmed     |
| Net revenue                                  | Rs 4,195   |                                  |
| Less store / payment fees                    | Rs 743     | Assumed 15% of gross             |
| Less cloud storage (about 785 GB)            | Rs 1,570   | Assumed Rs 2 per GB per month    |
| Left for other costs and profit              | Rs 1,882   | Before books, marketing, support |

| **One memory book sold** | **Amount** | **Assumption**                            |
|--------------------------|------------|-------------------------------------------|
| Selling price            | Rs 1,299   | Price includes GST                        |
| Net of GST               | Rs 1,101   | Assumed 18%, check rate for printed goods |
| Printing and shipping    | Rs 650     | Placeholder, get real quotes              |
| Payment fee              | Rs 26      | Assumed 2%                                |
| Left per book            | Rs 425     | About 33% of net price                    |

- **Watch free-user storage.** Free users cost money every month, so keep the free plan generous but bounded.

- **Books make money in bursts.** Subscriptions give steady income, books give peaks around Diwali, anniversaries and year-end.

- **Compliance.** GST, a business structure, trademark for the name, privacy policy and terms are needed before launch. We should take advice from a professional on each.

> **Pricing principles:** never hold memories hostage, never delete anything if someone stops paying (they just cannot add more), always keep export free, and price for love, not for squeezing.

# 8. Building a strong community

A community is not a feed or a headcount. It is people who feel this app belongs to them. For a memory app, the community is built from small, warm, private circles, not from a big public crowd.

[Diagram: flywheel diagram]

Every shared memory is also an invitation. When someone tags a friend, that friend joins, saves their own days, and invites their own circle. That is our natural growth engine, and it grows from love, not from ads.

## Four pillars of our community

| **Pillar**  | **What we do**                                                                                                                                                 |
|-------------|----------------------------------------------------------------------------------------------------------------------------------------------------------------|
| Trust       | Be loud about privacy. No ads, no selling data, easy export and delete. A community only forms where people feel safe.                                         |
| Belonging   | Circles, shared memories and weekly prompts make people feel part of a small group that matters to them.                                                       |
| Ritual      | Weekly prompts, 30 days of memories challenges, anniversaries, a yearly “Memory Day” to look back together.                                                    |
| Recognition | Founding Member badge, featured stories (always with permission), early access to features, and a public roadmap that credits the people whose ideas we build. |

## Our growth plan, stage by stage

| **Stage**                        | **What we do**                                                                                                                                                                                                                |
|----------------------------------|-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| Stage 1: the first 100 true fans | Our own friends and their circles. Ten couples, ten travel groups, ten families. Free for them. Sit with them, listen, fix things weekly. Create a WhatsApp group “Memory Makers” for honest feedback.                        |
| Stage 2: 100 to 1,000            | College campuses (farewell books, batch circles), trekking and travel clubs, couples' communities, and Instagram Reels showing real prompts and (with permission) real stories. Student ambassadors earn free Plus and books. |
| Stage 3: 1,000 and beyond        | Partnerships with photographers, wedding planners and travel creators. Referral rewards: “Gift a friend a month of Plus, get a month free”. Seasonal campaigns around Valentine's Day, Diwali and New Year.                   |

## Community ideas we can start on day one

- **“30 days of memories” challenge:** a private challenge with a gentle badge at the end. Share the badge, not the memories.

- **Weekly prompt:** a theme every Sunday (for example “The meal that tastes like home”). People answer in their circles.

- **Story of the month:** with full permission, we feature a user's story on our page. It shows others what is possible and makes the person feel special.

- **Memory Night:** small offline or online meetups where friends open their old days together, a very emotional and shareable moment.

- **Founding Members:** the first 500 supporters get a special badge, lifetime perks and a say in the roadmap.

- **Open roadmap:** show what we are building next and who asked for it. People protect what they helped build.

## How we will know it is working

| **Number to track**              | **Why it matters**                                                   |
|----------------------------------|----------------------------------------------------------------------|
| Memories saved per user per week | Shows if the habit is forming.                                       |
| Day 7, Day 30 retention          | How many people come back after the first week and month.            |
| Shared memories per active user  | Our growth engine. More sharing means more new users.                |
| Invites sent and accepted        | Shows if the flywheel is spinning.                                   |
| Books and gifts ordered          | Shows emotional value and revenue together.                          |
| Words people use to describe us  | If they say “peaceful”, “safe” and “mine”, we are on the right path. |

> **Safety rules for the community:** everything is private by design, easy block and report, no public comments, and clear rules against misuse. A warm community must also be a safe one.

# 9. How we will build it, in brief

Roles and who does what, we will discuss together later. Here is only the plan for the product itself. We start small, test with real people, and add features only when people ask.

[Diagram: arch diagram]

| **Version**                    | **What it includes**                                                                                                                                                  |
|--------------------------------|-----------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| Version 1: the private diary   | Sign-up and login, app lock, calendar with marked days, day page (text, mood, photos, voice, place), search, backup and export, daily gentle reminder. Android first. |
| Version 2: shared memories     | Tag and invite people, accept flow, contributor labels, privacy levels, “On this day”, trips, weekly recap, circles and prompts, home-screen widget.                  |
| Version 3: keepsakes and plans | Video, memory books (PDF and printed, voice QR), time capsule, year-in-review, Plus and Family plans, gifting, iPhone version.                                        |
| Version 4: grow and deepen     | Voice transcripts and smarter search, event packs, voice-story interviews, legacy contact, partner integrations, web version to read memories on a big screen.        |

[Diagram: roadmap diagram]

The tools we plan to use are free or very cheap to start: Figma for designs, FlutterFlow or Flutter for the app, Firebase or Supabase for login, data and storage, and GitHub for code. We learn step by step, and we test every stage with real couples and travellers before moving on.

# 10. Being honest about the hard parts

| **What could go wrong**                                                     | **How we handle it**                                                                                                    |
|-----------------------------------------------------------------------------|-------------------------------------------------------------------------------------------------------------------------|
| Storage costs grow, because “saved forever” means paying forever            | Compress media, limit free storage, price paid plans to cover cost, and track cost per user from day one.               |
| People write very personal things, so one privacy mistake can destroy trust | Strict rules, app lock, regular checks, clear policy, and we never rush features that touch privacy.                    |
| Most journal habits fade after a week                                       | Tiny capture, gentle prompts, widgets, shared memories and circles that give a reason to return.                        |
| Big companies could copy parts of it                                        | We win on trust, focus and community: the niche of couples, travellers and families, with shared memories at the heart. |
| We are busy and energy will dip                                             | Small goals every two weeks, honest check-ins, and celebrating every small win.                                         |
| Trying to build everything at once                                          | Version 1 stays tiny. Features come only when real users ask.                                                           |

> **Friendship first.**

# 11. Your thoughts, and one last thing from me

Please read this once more with your own memories in mind, then tell me honestly:

| **Question**                                    | **Your answer** |
|-------------------------------------------------|-----------------|
| Which screen excited you most?                  |                 |
| Which feature would you use first?              |                 |
| What is missing, in your opinion?               |                 |
| Which way of earning feels right to you?        |                 |
| What would make you tell your friends about it? |                 |
| What worries you a little?                      |                 |

> **A small exercise, just for us.** Write 3 lines about your most special day this year, the way you would write it in our app. That is exactly what our users will do.

|     |
|-----|
|     |
|     |
|     |

**One last thing**

I am a CA student. I know the odds, and I know how many ideas never leave a notebook. But I also know that the things worth doing are rarely the safe ones. I really, truly want this to work, and I would love to build it with the people I trust most.

*Years from now, I hope we open our own app, tap the day we started, and smile at how far we came. Dil se, thank you for reading.*

**\[Om Gour\]**

\[9630490739 ommgour14@gmail.com\]
