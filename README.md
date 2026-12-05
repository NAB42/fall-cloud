# fall-cloud
BYU-I ITM 101 Project

https://fall-cloud.web.app

Our web app plan is to create a consolidated area for small business to plan, collaborate, and stay on the same page with specific pipelines and progressions. Often small businesses struggle because they don't have a centralized location for keeping track of plans and tasks. This app will help address that issue.
The main page has a dashboard and whiteboard area where an overview can be shown as well as a location for miscellaneous thoughts and ideas. Some features include:

~ A shared calendar for employees and employers to use to organize specific events/tasks throughout the day and week.

~ A shared project pipeline with an ordered phase map and a progress bar. Assign tasks to phases and set prerequisites to show which phases are blocked. A phase completes when it has at least one task, all its tasks are complete, and all its prerequisites are complete.

~ Multi-user collaboration. Due to the cloud capabilities, different people will be able to get on and edit/move things around to allow for effective communication and collaboration.

~ A space for specific tasks. These tasks can have deadlines, be assigned to specific people, and be marked as TODO, in-progress, or complete.

~ An overall dashboard with whiteboard. This will have a progress bar for the current pipeline, a small overview of the calendar, and some top tasks that can be filtered. To the side is a place for a whiteboard, which is basically a free space for people to brainstorm and come up with ideas.

## Run locally

From the repo root, run `live-server public --port=8080`. You can also install dependencies with `npm ci` and start the local server with `npm start`. Open `http://localhost:8080` and sign in with Google. Tasks and Whiteboard connect to the Firebase project in `public/config.js`. If Google sign-in rejects the local origin, add the loopback hostname you use under Authentication → Settings → Authorized domains in the Firebase Console. Run `npm test` for the legacy local whiteboard service checks.

## Deploy to Firebase

From the repo root, deploy Hosting and Firestore rules with `firebase deploy --only hosting,firestore:rules --project fall-cloud`. The first whiteboard save creates `workspaces/whiteboard`, and saving the first phase creates `workspaces/pipeline` in the existing Firestore database.

Open Pipeline, choose **Add phase**, and select any prerequisite phases. Use **Assign task** to place an existing task in a phase, then update its status on Tasks. Dashboard progress shows the percentage of phases that are complete.

Events added in Calendar are stored in Firestore and update the Dashboard preview alongside upcoming task deadlines. To share events entered before this change, open Calendar in the browser where you created them and choose **Share local events**. The sample events are excluded from the import.

The workspace is shared by all accounts that can sign in to the project. The Whiteboard and dashboard preview update as edits are saved. If two people edit the same version, the second editor keeps their draft and can choose which version to use.

If you used the local whiteboard server, copy any notes you want to keep from `.data/whiteboard.json` into the shared board.
