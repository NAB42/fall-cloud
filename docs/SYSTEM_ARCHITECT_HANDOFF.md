# Fall Cloud: system architect handoff

## Target AWS architecture

```text
CloudFront + S3 frontend
          |
          v HTTPS
Nginx on EC2 -> Dockerized Node/Express API
                         |        |        |
                         v        v        v
                    RDS PostgreSQL Cognito Private S3 files
```

The frontend must never connect directly to PostgreSQL. Project files must remain private in S3; the API should issue short-lived presigned URLs after checking project membership.

## Current status

The existing application is an early prototype using Firebase authentication, partial Firestore tasks, browser `localStorage`, and a local JSON/Socket.IO whiteboard.

Added production foundation:

- `database/schema.sql`: PostgreSQL schema for users, organizations, memberships, projects, invitations, stages, tasks, events, files, whiteboards, and activity.
- `server/db.js`: PostgreSQL access layer.
- `server/auth.js`: Cognito JWT verification hook.
- `server/storage.js`: S3 presigned upload hook.
- `server/api.js`: initial health, user, organization, project, task, and file routes.
- `Dockerfile`: Node API image.
- `docker-compose.yml`: optional development API/PostgreSQL setup.
- `docker-compose.ec2.yml`: EC2 API setup using RDS.
- `.env.example`: runtime configuration template.
- `docs/DEPLOYMENT_PREP.md`: deployment preparation notes.

No Git commit has been created.

## Database recommendation

Use PostgreSQL on Amazon RDS. MySQL is relational SQL, not NoSQL. DynamoDB is the AWS NoSQL alternative, but this project has many related records, so PostgreSQL is the better default for relationships, foreign keys, transactions, constraints, and permission queries.

## Permission model

Organization roles: `owner`, `admin`, `member`.

Project roles: `manager`, `editor`, `viewer`.

Every API request must verify authentication, organization membership, project membership, and the role allowed for the requested action. Frontend-only access checks are not sufficient.

## AWS resources to prepare

### EC2

- Amazon Linux 2023 or Ubuntu.
- Docker Engine installed directly on EC2; Docker Desktop is not required.
- Nginx installed or running in its own container.
- IAM instance role attached to EC2.
- SSH restricted to approved IP addresses.
- HTTP/HTTPS allowed as required.
- PostgreSQL port `5432` not exposed publicly.

AWS EC2 Docker reference: https://docs.aws.amazon.com/AmazonECS/latest/developerguide/create-container-image.html

### RDS PostgreSQL

- Create it in the same region as EC2.
- Keep it private when possible.
- Allow port `5432` only from the EC2 security group.
- Create the `fall_cloud` database and application user.
- Enable backups.

### Cognito

- Create a User Pool and app client.
- Configure callback and logout URLs.
- Configure Google federation if required.
- Record the issuer URL and app client ID.
- Decide how Firebase users map to Cognito users.

Cognito reference: https://docs.aws.amazon.com/cognito/latest/developerguide/authentication.html

### S3 and CloudFront

Use separate buckets for frontend assets and private project files. Use CloudFront Origin Access Control for the frontend where possible. Do not make the project-file bucket public. Use presigned URLs for authorized uploads/downloads.

S3 presigned URL reference: https://docs.aws.amazon.com/AmazonS3/latest/userguide/using-presigned-url.html

Recommended file key: `projects/{projectId}/{fileId}/{originalFilename}`.

## EC2 environment file

Create `.env` directly on EC2 and never commit it:

```env
NODE_ENV=production
PORT=8080
PUBLIC_ORIGIN=https://your-frontend-domain.example
CORS_ORIGIN=https://your-frontend-domain.example
DATABASE_URL=postgresql://planner_app:password@your-rds-endpoint:5432/fall_cloud
DATABASE_SSL=true
COGNITO_ISSUER=https://cognito-idp.us-east-1.amazonaws.com/your-user-pool-id
COGNITO_AUDIENCE=your-cognito-app-client-id
AWS_REGION=us-east-1
S3_FILES_BUCKET=your-private-project-files-bucket
S3_PRESIGNED_URL_SECONDS=900
```

Use an EC2 IAM role for S3 access instead of storing AWS access keys in `.env`.

## Docker deployment on EC2

After SSHing into EC2 and placing the project in `/home/ec2-user/fall-cloud`, run:

```bash
cd /home/ec2-user/fall-cloud
docker compose -f docker-compose.ec2.yml build
docker compose -f docker-compose.ec2.yml up -d
docker compose -f docker-compose.ec2.yml ps
docker compose -f docker-compose.ec2.yml logs -f api
```

The EC2 Compose file runs only the Node API and connects to RDS through `DATABASE_URL`. The API binds to `127.0.0.1:8080`, so Nginx can proxy to it without exposing port 8080 publicly.

## Nginx

Nginx should terminate HTTPS, proxy `/api/` to `127.0.0.1:8080`, proxy `/socket.io/` with WebSocket upgrade headers, redirect HTTP to HTTPS, and keep the API port private.

## Migration sequence

1. Apply the schema to a non-production PostgreSQL database.
2. Finish Cognito authentication and backend authorization.
3. Replace frontend `localStorage` with API calls.
4. Remove the duplicate Firestore task implementation.
5. Migrate tasks, stages, calendar events, and whiteboards.
6. Add invitations and membership management.
7. Add S3 file upload/download flows and metadata.
8. Authenticate Socket.IO and scope connections to project rooms.
9. Add comments, activity history, validation, rate limiting, logging, monitoring, and backups.
10. Test permissions end-to-end before production deployment.

## Push-readiness assessment

The changes are **not yet ready to push as a production-ready release**. The frontend is not connected to the new API; Firebase and Firestore are still active; Cognito and S3 are not configured; the API has not been tested against PostgreSQL; `package-lock.json` needs regeneration; tests have not run because npm is unavailable here; permission coverage is incomplete; and EC2 Compose has not been tested on the target instance.

Before pushing, run `npm install`, `npm test`, `docker build -t fall-cloud-api .`, `docker compose config`, `git status`, and `git diff` on a machine with Node/npm and Docker. Do not stage `.env`, credentials, generated data, or unrelated ZIP files.
