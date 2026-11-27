<div align="center">

# StudyPrepApp

### A focused study planner for building consistent daily habits.

Create a personalized study plan, follow your daily timeline, and keep track of your progress.

![Expo SDK 58](https://img.shields.io/badge/Expo-SDK%2058-000020?logo=expo)
![React Native 0.88](https://img.shields.io/badge/React%20Native-0.88-61DAFB?logo=react)
![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript)
![Platforms](https://img.shields.io/badge/Platforms-Android%20%7C%20iOS%20%7C%20Web-52606D)

</div>

## Overview

StudyPrepApp is a cross-platform study-planning app built with Expo, React Native, and TypeScript. Learners can choose a curriculum or preparation track, get a daily study timeline, and track completed sessions.

## Highlights

- **Personalized setup** for 10th Class, Intermediate, B.Tech, and Job Preparation.
- **Daily study timeline** with subject-based sessions and scheduled reminders.
- **Flexible sessions** that can be completed or skipped and rescheduled.
- **Progress tracking** with daily streaks and completed-session counts.
- **Full Stack Development course progress** for the IT job-preparation track.
- **Voice preview** to test spoken study announcements.

## App flow

The diagram below shows the main path from opening the app to managing the daily plan. GitHub renders Mermaid diagrams directly in this README.

```mermaid
flowchart TD
    A([Open app]) --> B{Active session saved?}
    B -- No --> C[Sign in or create account]
    B -- Yes --> D{Study profile saved?}
    D -- No --> E[Personalize study profile]
    D -- Yes --> F[Dashboard]
    C --> E
    E --> F
    F --> G[View today's timeline]
    G --> H{Choose session action}
    H -- Complete --> I[Update progress]
    H -- Skip --> J[Reschedule session]
    I --> K[Review streak and next session]
    J --> K
    K --> G
```

### Daily study cycle

```mermaid
flowchart LR
    A[Choose study track] --> B[Generate daily schedule]
    B --> C[Receive session reminder]
    C --> D[Study]
    D --> E{Finished?}
    E -- Yes --> F[Mark complete]
    E -- Not now --> G[Skip and reschedule]
    F --> H[Refresh progress]
    G --> H
    H --> I{More sessions today?}
    I -- Yes --> C
    I -- No --> J([Finish for today])
```

## Get started

### Prerequisites

- Node.js and npm
- Expo Go for a quick device preview, or an Android/iOS simulator

### Install and run

```bash
git clone https://github.com/AKHIL8760/Study_Preparation.git
cd Study_Preparation
npm install
npm start
```

Use the Expo CLI prompts to open the app on a device or simulator. You can also start a specific target:

```bash
npm run android
npm run ios
npm run web
```

> **Note:** Scheduled notifications and custom notification sounds may require a development or production build instead of Expo Go.

## Built with

| Technology | Purpose |
| --- | --- |
| Expo SDK 58 | App tooling and native capabilities |
| React Native 0.88 | Cross-platform user interface |
| TypeScript 6 | Type-safe application code |
| React Navigation | Screen navigation |
| AsyncStorage | On-device profile and session data |
| Expo Notifications | Local study reminders |
| Expo Speech | Spoken announcements |

## Project structure

```text
StudyPrepApp/
├── App.tsx                  # App startup and navigation
├── assets/
│   └── sounds/              # Notification sounds
└── src/
    ├── data/                # Curriculum and subject data
    ├── screens/             # Login, onboarding, and dashboard
    ├── services/            # Notification and alarm helpers
    ├── utils/               # Study schedule generation
    ├── navigation.ts        # Navigation and profile types
    └── theme.ts             # Shared visual styles
```

## Data and authentication

Profiles, plans, and account data are stored on the device with AsyncStorage. There is currently no backend or cloud synchronization. **The sign-in flow is for local development/demo use only:** passwords are stored on-device in plain text. Do not use real or reused passwords.

## Builds

EAS build profiles for development, preview, and production are defined in `eas.json`. To create a preview Android build, install and sign in to the EAS CLI, then run:

```bash
npm install --global eas-cli
eas login
eas build --profile preview --platform android
```

## License

See [LICENSE](./LICENSE).
