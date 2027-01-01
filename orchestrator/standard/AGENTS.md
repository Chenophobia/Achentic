# app-template

## What this app is

A starting point for an app that agents build. Replace this with what the app is for and what must never be lost.

## Commands

Install: `npm ci`
Start: `npm start`
Checks: `npm run gates`

## Where things are

- `src/` the app
- `test/` its tests

More: the notes of this project. The folder is named in your task; without a name there, it is the folder of this project on the disk in the setting `ACHENTIC_NOTES`. Read `architecture.md` and the notes of the features you are about to change.

## Rules only this app has

- None yet.

## Code rules

The gates enforce them. TypeScript strict, no `any`, no non-null `!`, no comments, imports use the `.ts` extension. Data from outside is `unknown` until it is parsed.

## Never

- Push, release or delete data.
- Change the checks or this file.
- Write a key or a password anywhere.

## Done means

Achentic runs the checks and all tests, so run only the tests and browser flows of what you changed, never all of them. The ticket's own check passes on the running app, and the report says what was not tested.
