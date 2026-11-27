# StudyPrepApp

StudyPrepApp is an Expo and React Native study planner. It helps learners build a daily study routine, track sessions, and get reminders.

## Features

- Create an account on the device and personalize a study plan.
- View a daily study timeline, mark sessions complete, or skip and reschedule them.
- Track study streaks and completed sessions.
- Schedule study reminders and test spoken announcements.
- Track progress through the included Full Stack Development course plan.

## Requirements

- Node.js and npm
- Expo Go for a quick device preview, or an Android/iOS simulator

## Getting started

```bash
git clone https://github.com/AKHIL8760/Study_Preparation.git
cd Study_Preparation
npm install
npm start
```

Follow the Expo CLI prompts to open the app on a device or simulator. You can also start a specific target with:

```bash
npm run android
npm run ios
npm run web
```

Some native capabilities, such as scheduled notifications and custom notification sounds, may require a development or production build rather than Expo Go.

## Data and authentication

Profiles, plans, and account data are stored locally on the device using AsyncStorage; there is no backend or cloud synchronization. The current sign-in flow is for local development/demo use only: passwords are stored on-device in plain text. Do not use real or reused passwords.

## Building with EAS

The project includes EAS build profiles for development, preview, and production in `eas.json`. Configure and authenticate the EAS CLI for your account before starting a build.
