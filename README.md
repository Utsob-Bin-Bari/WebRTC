# WebRTC calling prototype (React Native)

Peer-to-peer calling in React Native with [react-native-webrtc](https://github.com/react-native-webrtc/react-native-webrtc), using Firebase Firestore for signalling and presence. Both audio and video calling were prototyped; this repository holds the stable audio-calling version.

Built to evaluate whether in-house WebRTC calling could replace the 100ms SDK in a production app. After the evaluation the team chose to stay on 100ms.

## How it works

- **Presence:** each signed-in user writes `users/{id}` with `status: 'online'`; the user list shows who can be called.
- **Call lifecycle:** the caller creates an SDP offer and a `calls/{callId}` document (`pending`); the callee answers (`answered`), rejects (`rejected`) or either side hangs up (`ended`).
- **Signalling:** offers, answers and ICE candidates travel as messages in a `signaling` collection, delivered to the other peer through Firestore `onSnapshot` listeners.
- **ICE:** Google's public STUN servers. Candidates that arrive before the remote description is set are queued and applied once it is.
- **Media:** microphone access with runtime permission checks on Android and iOS, and a 10-second timeout on `getUserMedia`.

## What a production version would still need

- A TURN server, so calls connect behind symmetric NATs and strict firewalls (STUN alone doesn't cover them).
- An SFU for group calls, plus recording, reconnection on network changes, and call quality metrics.

## Stack

React Native 0.80 (CLI), react-native-webrtc, Firebase Firestore (@react-native-firebase), React Navigation, Redux Toolkit.

## Project structure

```
src/
  services/
    WebRTCService.js           peer connection, offer/answer, ICE queueing, media
    FirebaseSignalingService.js presence, call documents, signalling messages
    PermissionService.js       microphone permissions (Android and iOS)
  components/
    UserList.js                online users to call
    CallScreen.js              in-call UI
```

## Run it

1. Create a Firebase project with Firestore enabled.
2. Download your own config files and place them at `android/app/google-services.json` and `ios/GoogleService-Info.plist` (they are gitignored).
3. Install and run:

```bash
yarn install
yarn pod-start        # iOS: bundle install + pod install
yarn ios              # or: yarn android
```

Test with two devices or simulators signed in as different users.
