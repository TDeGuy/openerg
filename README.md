# OpenErg

OpenErg is a free Android companion app for the Concept2 PM5 monitor on RowErg, SkiErg and BikeErg.
It connects to your erg over Bluetooth, shows every metric the monitor reports, and keeps a logbook of your
workouts on the phone. There are no accounts, no subscriptions and no paywalls. Your data stays on your phone.

> **Android only for now.** An iPhone version is not available yet.

## Download

You do not need an Expo account or a computer to install OpenErg.

1. On your Android phone, open the [Releases page](https://github.com/TDeGuy/openerg/releases).
2. Tap the latest version and download the `.apk` file.
3. Open the file. If Android asks, allow installs from your browser or file app.

Installing a newer version over an older one keeps your workouts. You can see the installed version in
Settings → About.

## What it does

- **Live rowing screen.** Build your own pages of stat tiles and graphs. The landscape screen also shows a
  live force curve with ideal, previous and average overlays, a pace boat and splits.
- **Built-in coxswain.** Spoken pacing, technique, interval and race-plan calls. See [docs/COXSWAIN.md](docs/COXSWAIN.md).
- **Workouts.** A library of 48 built-in workouts and a builder for single pieces, fixed and variable intervals,
  and unlimited intervals. Workouts are programmed onto the PM5.
- **Logbook.** Pacing and force-curve analysis, interval comparison, best efforts, personal records, trends,
  and a compare view. You can race a previous result as a ghost.
- **Tools.** A pace and watts calculator, a race predictor, training zones and a weight adjustment.
- **Export and backup.** Export CSV, TCX or JSON files, and make a full backup that you can restore later.
- **Simulator.** A built-in PM5 simulator, so you can try everything without an erg.

## Pairing with a PM5

On the PM5, go to **Menu → Connect** (or **More Options → Turn Wireless On**). In the app, go to **Connect**
and pick your PM5 by its serial number. You can pair an optional Bluetooth heart-rate strap on the same screen.

## Uploads to Strava and Concept2 Logbook

The in-app upload is not finished yet. Until it is, export a TCX file from the app and upload it by hand to
Strava, TrainingPeaks or the Concept2 Logbook.

## Known limits

- The in-app Strava and Concept2 Logbook upload is not finished (see above).
- OpenErg does not do online real-time racing, or Apple Health or Health Connect sync.
- The spoken coxswain voice and the Bluetooth features beyond the basics are still being tested on real ergs.

## License

OpenErg is licensed under GPL-3.0. See [LICENSE](LICENSE).

Dependency licences are indexed in [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md).

## Privacy policy

The policy is published at [https://tdeguy.github.io/openerg/privacy.html](https://tdeguy.github.io/openerg/privacy.html).

OpenErg is not affiliated with Concept2. PM5, RowErg, SkiErg and BikeErg are trademarks of Concept2.
