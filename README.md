# Intelligent Cloud Business Management System

Self-hosted source code, version 0.2.0 — functional development release.

The CEO and employees use different dashboards, stored in one shared database. The system starts empty; no fictitious financial records or employee accounts are included. The first CEO account is generated at installation and must change its password at first login.

## Features
- CEO My Day: due and overdue actions, seven-day view, decision queue, routine checklist, company executive dashboard and department filters.
- Employee My Work: assigned tasks with progress, notes, Done and Needs review actions, assigned records and approval requests. Staff cannot create tasks.
- Role-based modules: sales pipeline, customers, projects, finance, collections/payables, contract renewals, KPIs, targets, risks, meetings, tasks, and approvals.
- CEO user administration: create staff accounts, deactivate/reactivate, reset temporary passwords.
- Server-side permission checks, password hashing, session expiry, CSRF protection, login rate limits, record version checks, audit log and CSV export.
- PostgreSQL with Docker Compose for Linux. Python WSGI backend and responsive vanilla JS frontend, chosen to reduce build complexity; there is no React/Node build step.
- A local SQLite developer mode and automated API integration test.

## Before use
This is a development release. The automated tests used SQLite; Docker/PostgreSQL and browser UI have not yet been end-to-end tested on the target server. Have an IT administrator review and test the deployment, HTTPS, authentication, permissions, backups, restoration and security before entering real company data. The prior ChatGPT Site stores data separately in browsers; this new application does not automatically import or synchronize those records.

## Install on Linux
Requirements: Linux server, Python 3, Docker Engine and Docker Compose v2, network access to approved container/package registries during the build, enough disk space for database and backups. Installation of Docker varies by distribution, so follow the official distribution-specific Docker installation instructions. Run these commands in the extracted project folder as an authorized Docker administrator:
```sh
chmod +x setup.sh backup.sh
./setup.sh
docker compose ps
docker compose logs --tail=100 app
```
The setup script creates a private .env with a random database password and a random initial CEO password. It never overwrites an existing .env. Inspect it privately (do not email or post the credentials):
```sh
grep '^CEO_' .env
```
First login: username ceo, password from CEO_INITIAL_PASSWORD in .env. Change the password at the first sign-in. The initial value is only used if there is no CEO account in the database. After initial login, preserve the .env for database configuration and replace the initial password setting with a fresh random unused value. Do not commit .env to Git.

The application binds to 127.0.0.1:8080 on the Linux server. PostgreSQL is on the internal Compose network and is not published to the LAN. Secure cookies are enabled by default. Use HTTPS before enabling staff access.

## Office access and HTTPS
Configure an internal DNS record (for example ceo.office.example, replace with your organization's actual hostname) pointing to the server. Set up an existing trusted HTTPS reverse proxy on the server using your organization's certificate and private key. A sample Nginx server block is in nginx.example.conf; replace the hostname and both certificate paths before enabling it. Ask your administrator to restrict inbound HTTPS to the office network or authenticated VPN. Do not expose port 8080 or the database publicly. A remote employee should use the company VPN, or a separately reviewed zero-trust access solution. Do not open the raw HTTP port for office users.

Once HTTPS is configured, users open the same company URL. Server-side authorization determines which UI is displayed; all roles use one light theme: a management dashboard for managers and a simpler task-focused workspace for staff. No extra desktop installer is needed.

## User roles and access
- CEO: all modules and units, financial reports, approvals, employee account administration, records deletion, audit log.
- Deputy: operational records and tasks across units, but not finance/collections, user management, CEO approvals or audit.
- Sales manager: operational records in Hardware & Software, assignments within that division, and task review.
- Cloud manager: operational records in Cloud Services, assignments within that division, and task review.
- Sales employee: own or assigned sales/customer/task records in their division, assigned cross-unit tasks and approval requests.
- Cloud engineer: own or assigned operations and technical work; assigned cross-unit tasks and approval requests.
- Accountant: finance/collections/contracts across units and permitted corporate work; no CEO account management.
- Employee: own/assigned tasks, meeting records, risks and approval requests.
- Only CEO, deputy, sales manager and cloud manager may create tasks. The API returns HTTP 403 to every other role (including accountant).
- CEO only may approve/reject executive approval requests. A manager may mark tasks Approved. An employee can submit for review using Needs review.
- Operational status and financial records use separate categories. Confidential CEO records should be kept in the Corporate unit and not assigned to employees.
- Account deactivation and password reset revoke all sessions. The app logs login, record creation/update/deletion, and user administration actions. The audit log is not tamper-proof against database administrators.

## Daily workflow
1. CEO signs in, lands on My Day, and selects Load CEO routine to add the suggested daily checklist.
2. Assign tasks with employee, department, due date and priority.
3. Employee signs in, sees assigned tasks in My Day, adds progress/results in the notes, and changes status.
4. CEO reviews status, sees updates on refresh (the My Day and overview screens also refresh periodically), and can mark tasks approved.
5. For financial reporting, accountants enter Revenue and Cost into Finance, and customer/supplier invoices into Collections & payables. These are management records, not a certified accounting system. Avoid entering an invoice amount twice as recognized revenue; use the correct accounting period and consult your accountant.
6. Use the CSV export in each module for reporting; totals show all recorded dates for the unit and are not an official P&L.

## Backups
Run as the installation administrator:
```sh
./backup.sh
```
Backups are PostgreSQL custom-format dumps in backups/. Schedule daily after hours, for example via an authorized user's crontab (replace the directory):
```cron
0 1 * * * /opt/intelligent-cloud-server/backup.sh
```
Store an encrypted copy on a separate secured system; dumps contain business data and account password hashes. Establish a retention policy and test restores to a *separate test database* before relying on them. Do not run a destructive restore over production. For verification, on the server:
```sh
docker compose exec -T db pg_restore --list < backups/REPLACE_WITH_BACKUP.dump
```
Database volume persists through normal container restarts. Do not run docker compose down -v unless you intend to permanently remove the database volume.

## Developer test (SQLite, no Docker required)
```sh
python3 -m unittest discover -s tests -v
node --check static/app.js   # Optional JS syntax check, requires Node
```
For isolated localhost demo ONLY:
```sh
export DATABASE_URL=sqlite:///data/demo.db
export CEO_INITIAL_PASSWORD="$(python3 -c 'import secrets; print(secrets.token_urlsafe(24))')"
export COOKIE_SECURE=0
printf 'Local demo initial password: %s\n' "$CEO_INITIAL_PASSWORD"
python3 app.py
```
Open http://127.0.0.1:8080 on that machine. Plain HTTP is only for this isolated demo. Do not enter sensitive company data in the demo; do not expose the development server to the LAN. Use secure HTTPS deployment for employees.

## Files
- app.py: database adapters, schema, authorization, sessions, APIs, WSGI entry.
- wsgi.py: production WSGI bootstrap.
- static/: CEO and employee web interfaces.
- compose.yaml, Dockerfile, requirements.txt: Linux/PostgreSQL build.
- setup.sh, backup.sh, nginx.example.conf: setup and operations.
- tests/test_api.py: integration test covering login, mandatory password change, role isolation, assignment, approvals, CSRF, stale version, account revocation and audit.

## Separate frontend source pages (v0.2)
Open previews/manager-preview.html or previews/employee-preview.html locally to inspect the layouts. These static previews are read-only and not connected to the server. Live authenticated entrypoints are /manager.html and /employee.html. manager.js and employee.js implement distinct dashboard views; app.js contains common workflows. The client redirects based on the authenticated /api/me role; all access controls are enforced by app.py. Department managers see operational team metrics; company financial aggregates are CEO-only. The accountant has the employee-style interface with finance modules granted by the backend.
