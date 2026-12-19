<p align="center">
  <img src="screenshots/banner.png" alt="JobSeer" width="100%">
</p>

<p align="center">
  <a href="#run-it">Run it</a> · <a href="#how-it-runs">How it runs</a> · <a href="#more-screenshots">Screenshots</a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/python-3.11+-3776AB?style=flat-square&logo=python&logoColor=white" alt="Python 3.11+">
  <img src="https://img.shields.io/badge/postgres-CloudNativePG-336791?style=flat-square&logo=postgresql&logoColor=white" alt="Postgres">
  <img src="https://img.shields.io/github/license/Colewiz7/jobseer?style=flat-square&color=e09274" alt="MIT license">
</p>

<p align="center">
  <img src="screenshots/hero.png" alt="The JobSeer inbox on desktop and the queue on a phone" width="100%">
</p>

<p align="center"><img src="screenshots/divider.png" alt="" width="100%"></p>

## Why

I wanted DevOps, SRE and platform internships. The big internship lists are really software engineering lists, and filtering them for infrastructure work leaves you with almost nothing. Those roles get posted somewhere else, under titles that sound like the sales team.

So this reads the boards for me every six hours, throws out the noise, and sends the good ones to my phone. Then JobSeer keeps the rest of the hunt in one place, from the first look to the offer.

<p align="center"><img src="screenshots/divider.png" alt="" width="100%"></p>

## What it does

<table>
  <tr>
    <td width="50%"><img src="screenshots/feature-rank.png" alt="A posting with its score broken down"><br>Every posting gets a score, and you can see where each point came from.</td>
    <td width="50%"><img src="screenshots/feature-queue.png" alt="The apply queue with days left on each posting"><br>Deadlines show as days left, so nothing sneaks up on you.</td>
  </tr>
  <tr>
    <td width="50%"><img src="screenshots/feature-board.png" alt="The tracker board from applied to offer"><br>One board from applied to offer. Rejections sit off to the side.</td>
    <td width="50%"><img src="screenshots/feature-companies.png" alt="Companies in a grid, each name in its logo color"><br>Each company shows where you applied, who you know there and what's still open.</td>
  </tr>
</table>

New matches go to my phone through ntfy, on their own topic so they don't get lost in cluster alerts. Postings that never got pushed still keep their score, so I can check later why one didn't make the cut. The tracker has right click menus, drag to reorder, bulk actions and an interview calendar. It's all dark and set in a serif, since job hunting already feels like homework.

<p align="center"><img src="screenshots/divider.png" alt="" width="100%"></p>

## Run it

The quickest way is Docker. You need Docker with Compose and nothing else.

```sh
git clone https://github.com/Colewiz7/jobseer && cd jobseer
cp .env.example .env        # set POSTGRES_PASSWORD and JOBSCOUT_PASSWORD
docker compose up -d
```

Then open http://localhost:8080 and sign in with the password you set (any username works). That starts Postgres, brings the schema up, runs the dashboard and starts the scout, which scans right away and then every 6 hours. Phone alerts and AI overviews are optional, the comments in `.env.example` show how to turn them on. To use your own filters, copy `config/filters.yaml`, edit it and mount it the way `compose.yaml` shows.

Just want to look around first? `docker run --rm -p 8080:8080 ghcr.io/colewiz7/jobseer dashboard --demo` runs it on fake data with no database.

<details>
<summary><b>On Kubernetes</b></summary>

<br>

`deploy/k8s` is a kustomize base with Postgres, the dashboard, the scout CronJob and an hourly icon refresh.

```sh
cp deploy/k8s/jobseer.env.example deploy/k8s/jobseer.env   # fill it in
kubectl apply -k deploy/k8s
kubectl -n jobseer port-forward svc/jobseer 8080:80
```

The dashboard's scan now button starts a Job from the scout CronJob, which is what the Role in `rbac.yaml` is for. To use your own Postgres, drop `postgres.yaml` from the kustomization and point `DATABASE_URL` at it. Put an Ingress or your own proxy in front to reach it from outside the cluster. Mine runs behind Authentik with `JOBSCOUT_AUTH=authentik`.

</details>

<details>
<summary><b>From source</b></summary>

<br>

```sh
pip install -e .
python -m jobscout dashboard --demo        # try it with fake data, no database
```

With a real database

```sh
export DATABASE_URL=postgresql://...
python -m jobscout migrate                 # set up the tables
python -m jobscout run                     # scan the boards once
JOBSCOUT_SEED=true python -m jobscout run  # record only, push nothing
JOBSCOUT_AUTH=none python -m jobscout dashboard --host 127.0.0.1
```

Other handy ones

```sh
python -m jobscout --config config/filters.yaml check   # run the contract
python -m jobscout discover-boards                      # find board slugs
make test
```

</details>

> [!NOTE]
> The Python package and the CLI are still called jobscout. The scout is the part that runs on a schedule and JobSeer is the dashboard you actually look at.

<p align="center"><img src="screenshots/divider.png" alt="" width="100%"></p>

## How it runs

<p align="center">
  <img src="screenshots/how-it-runs.png" alt="Every six hours a job reads about 290 boards, filters and scores the postings, stores them in Postgres, sends the best new ones to your phone, and JobSeer shows the rest" width="100%">
</p>

A Kubernetes CronJob wakes up every six hours, reads every board, stores what it found, pushes what's new, and exits. Nothing in the pod holds state. The board list, filters and scoring weights live in a ConfigMap, so tuning the search is a commit and an Argo CD sync, not an image build.

<details>
<summary><b>Providers</b></summary>
<br>

A provider takes a fetcher, a board identifier and a display name, and returns postings or `None`. `None` means the board didn't answer. An empty list means nothing is open. A failed board should never retire jobs that are still live, so the two are kept apart.

| provider | board identifier | shape |
|---|---|---|
| Greenhouse, Lever, Ashby | slug | one GET of public JSON |
| Workday | tenant, wd number, site | paged POST, one query per search term |
| Amazon | a search query | one GET per query |
| Phenom | careers host | sitemap, then a detail fetch per plausible job |
| iCIMS | customer key (`amd`) | the company's career site JSON, or the portal's search page |
| Eightfold | host and tenant domain | the PCSX search the career page calls |
| Oracle Recruiting | Fusion pod and site | public REST search, US location id read per pod |
| SuccessFactors | career site host | search page, then JobPosting markup per job |
| SmartRecruiters, Workable | company identifier | public JSON search per term |
| Apple, Google, IBM, TikTok, ByteDance | the company | each site's own search, one adapter apiece |
| Company career sites (Gulfstream) | careers host | jobs sitemap, then JobPosting per job whose slug names a term |

Workday's search matches substrings, so searching `intern` also finds "Internal Audit". So the search runs once per infrastructure word, and the level gets checked locally afterward.

Tesla and General Dynamics Land Systems aren't supported. Both turn away anything that isn't a browser, even for robots.txt.

</details>

<details>
<summary><b>Scoring</b></summary>
<br>

A posting has to pass four checks before it gets a score. The title has to look like infrastructure work, it has to be a co-op or internship, it has to be in the US or remote, and it has to be for a term I want.

| signal | points |
|---|---|
| title names the work (`devops`, `site reliability`) | +100 |
| title only hints at it (`platform`, `technology`) | +25 |
| co-op | +40 |
| internship | +20 |
| names a wanted term | +30 |
| posted within a week | +10 |
| a discipline that shares the vocabulary | -60 |
| names a term that has already gone | -70 |

Duplicates collapse to one row. A floor keeps weak matches from ever being sent, and anything over the per run cap waits for the next run instead of getting dropped.

</details>

<details>
<summary><b>Config drift guard</b></summary>
<br>

The deployed config carries the boards and employers I'm actually targeting, so it isn't the one in this repo. Instead of comparing them byte for byte, both get tested against the same behavior. `tests/contract_cases.yaml` is the contract. This repo runs it against the default config and the gitops repo runs it against the ConfigMap it deploys. If either side drifts, a build fails.

</details>

<p align="center"><img src="screenshots/divider.png" alt="" width="100%"></p>

## More screenshots

<details>
<summary>Tracker, calendar, company page, profile and phone</summary>
<br>

<img src="screenshots/tracker.webp" alt="Tracker list grouped by stage with an agenda on the right" width="100%">
<img src="screenshots/calendar.webp" alt="Interview calendar" width="100%">
<img src="screenshots/company.webp" alt="A company page with applications, people and a timeline" width="100%">
<img src="screenshots/profile.webp" alt="Profile with saved answers and documents" width="100%">
<p align="center"><img src="screenshots/phone.webp" alt="Inbox and queue on a phone" width="70%"></p>

</details>

<sub>All the people and postings in these screenshots are made up.</sub>

<p align="center"><img src="screenshots/divider.png" alt="" width="100%"></p>

<p align="center"><sub>Built for one job hunt, hopefully a short one.</sub></p>
