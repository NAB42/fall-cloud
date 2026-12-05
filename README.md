# fall-cloud
BYU-I ITM 101 Project

https://fall-cloud.web.app

Our web app plan is to create a consolidated area for small business to plan, share files, collaborate, and stay on the same page with specific pipelines and progressions. Often small businesses struggle because they don't have a centralized location for keeping track of plans and tasks. This app will help address that issue. 
The main page has a dashboard and whiteboard area where an overview can be shown as well as a location for miscellaneous thoughts and ideas. The business using it will be able to customize a specific progression pipeline for their needs. Some features include:

~ A shared calendar for employees and employers to use to organize specific events/tasks throughout the day and week.

~ A pipeline map with a progression bar. For greater tasks or projects, this can be used for the different members of the business to keep track of what has been done and what has not. This is especially helpful for businesses that need things do be done in a specific order, and where communication might be lacking. Having this centralized progression map will help people stay on the same page.

~ A drop box for different people to share files quickly.

~ Multi-user collaboration. Due to the cloud capabilities, different people will be able to get on and edit/move things around to allow for effective communication and collaboration.

~ A space for specific tasks. These tasks can have deadlines, be assigned to specific people, and be marked as TODO, in-progress, or complete.

~ An overall dashboard with whiteboard. This will have a progress bar for the current pipeline, a small overview of the calendar, A button for accessing the dropbox area, and some top tasks that can be filtered. To the side is a place for a whiteboard, which is basically a free space for people to brainstorm and come up with ideas.

## Run locally

From the repo root, run `live-server public --port=8080`. You can also install dependencies with `npm ci` and start the local server with `npm start`. Open `http://localhost:8080` and sign in with Google. File Drop and Whiteboard connect to the Firebase project in `public/config.js`. If Google sign-in rejects the local origin, add the loopback hostname you use under Authentication → Settings → Authorized domains in the Firebase Console. Run `npm test` for the legacy local whiteboard service checks.

## Firebase setup for File Drop and Whiteboard

1. In the `fall-cloud` Firebase Console, open Storage and check that the default bucket is `fall-cloud.firebasestorage.app`. Create it if prompted. Firebase Storage requires the Blaze plan. If the bucket has a different name, update `storageBucket` in `public/config.js`. [Firebase Storage billing requirements](https://firebase.google.com/docs/storage/faqs-storage-changes-announced-sept-2024)
2. Apply the download CORS configuration with `gcloud storage buckets update gs://fall-cloud.firebasestorage.app --cors-file=storage.cors.json`. This replaces the bucket's CORS settings. Merge existing entries into the file first if the bucket already serves other origins, and add any custom Hosting domain to the origin list. [Cloud Storage CORS setup](https://docs.cloud.google.com/storage/docs/using-cors)
3. From this directory, deploy the app and rules with `firebase deploy --only hosting,firestore:rules,storage --project fall-cloud`. The first whiteboard save creates `workspaces/whiteboard` in the existing Firestore database. Uploads create objects under `shared-files/` in Storage.

The workspace is shared by all accounts that can sign in to the project. File Drop supports uploads up to 25 MiB per file. Uploaders can remove their own files. The Whiteboard and dashboard preview update as edits are saved. If two people edit the same version, the second editor keeps their draft and can choose which version to use.

If you used the local whiteboard server, copy any notes you want to keep from `.data/whiteboard.json` into the shared board. Reselect any files previously listed by the demo to upload their contents.
