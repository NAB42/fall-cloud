# Fall Cloud deployment preparation

This project is intentionally not committed or deployed by the development agent. Before production deployment, prepare the following items.

## AWS resources

- A private S3 bucket for project files.
- A separate S3 bucket for the frontend, preferably served through CloudFront.
- A CloudFront distribution with Origin Access Control for the frontend bucket.
- An EC2 instance for the Node.js API, or an equivalent managed compute service.
- An RDS PostgreSQL instance in private networking.
- A Cognito User Pool and app client.
- A domain name and DNS records if a custom URL is required.
- An ACM certificate if HTTPS is configured through CloudFront or an Application Load Balancer.

## Values to collect

Copy `.env.example` to `.env` on the server and fill in:

- `DATABASE_URL`
- `COGNITO_ISSUER`
- `COGNITO_AUDIENCE`
- `AWS_REGION`
- `S3_FILES_BUCKET`
- `PUBLIC_ORIGIN`

Never commit `.env`, database passwords, Cognito client secrets, or AWS access keys.

## IAM and networking

- Give the EC2 instance an IAM role that can write to and read from only the private files bucket.
- Allow the EC2 security group to reach PostgreSQL on port 5432.
- Do not expose PostgreSQL directly to the public internet.
- Allow HTTPS traffic to the API.
- Restrict the S3 frontend bucket so it is readable only through CloudFront.

## Data preparation

- Export any Firestore data that must be kept.
- Decide how existing Firebase users map to Cognito users.
- Identify which existing tasks belong to which project.
- Decide whether old localStorage demo data should be discarded or imported.
- Review and clean the existing `public.zip` artifacts before deployment.

## Local verification before deployment

1. Install Docker Desktop.
2. Start the local services with `docker compose up --build`.
3. Confirm `/api/health` responds successfully.
4. Apply or update the database schema through a migration process.
5. Run the test suite in an environment with Node.js and npm installed.
6. Test authentication, project permissions, task access, and file upload URLs.
7. Build and upload the frontend only after its API base URL points to the deployed API.

The default `docker-compose.yml` is a development convenience that runs PostgreSQL and the Node API together. AWS deployment should use `docker-compose.ec2.yml`, which runs only the Node API and expects `DATABASE_URL` to point to RDS. Nginx can remain in your existing container setup and proxy requests to the API on port 8080. The API port is bound to localhost so it is not directly exposed to the internet.

## AWS EC2 deployment commands

From the project directory on the EC2 instance:

```bash
docker compose -f docker-compose.ec2.yml build
docker compose -f docker-compose.ec2.yml up -d
docker compose -f docker-compose.ec2.yml ps
docker compose -f docker-compose.ec2.yml logs -f api
```

Before starting the container, create `.env` on EC2 and set `DATABASE_URL` to the RDS endpoint. Do not copy a development `.env` containing local database credentials into production.
