# 1073 Parts

Team website for building the robot. The **Mechanical** side tracks what to order, what to make, what's on the shelf and the budget. The **Software** side tracks the robot code: a task board linked to the team's repository, bugs and feature requests. Switch sides from the menu next to the logo.

## Projects

Work is split into **projects**, one per robot or season (for example "2027 Season", or a "Testing" project for trying things out). Each project has its own boards, orders, mechanisms, budget, software tasks and repository link. **Inventory, board stages, suppliers and the team are shared** by every project. Switch projects from the menu next to the logo; mentors add, rename and archive them under **Settings → Projects**, optionally starting with the same mechanisms as the open project.

## Mechanical

- **Orders**: add parts by searching supplier catalogs from inside the app, or by pasting a product link. Picking a variant fills in the full name (product + variant), SKU, price and link. Group by mechanism, supplier or status, filter by any of them, and export the list as CSV (**Orders → More**).
- **Paste product links**: on **Carts**, or **Orders → More**. Paste a list of links (from any supplier below), one per line with an optional quantity like `x3`, check the names and prices, and add them all at once.
- **Custom parts and the Board**: parts made in-house (plates, tubes, prints) are tracked with part number, CAD link, material, process, quantity made, who's making it and a due date. The **Board** tab is a drag-and-drop scrum board: custom parts move through stages (Design → Ready → Manufacturing → Done by default, editable under **Settings → Board stages**), and a second board shows purchased parts as Needed → Ordered → Arrived. It also has a list view, and filters by mechanism, person and process.
- **Checklists and My Tasks**: each custom part can have checklist tasks for its stages, assigned to people with due dates. **My Tasks** lists the tasks assigned to you: what to do for each part's current stage, what's coming later, and anything left behind in a stage the part has already passed.
- **Part files and 3D viewer**: attach STEP, STL, 3MF, OBJ, DXF, G-code or PDF files to a custom part (up to 100 MB each, stored in `data/files`). STEP/STL/3MF/OBJ files open in a built-in 3D viewer (rotate, zoom, pan). Attaching a model to a part with no photo renders a picture of it for the board card, and "Use this view as the part photo" saves any angle. The viewer libraries (three.js, OpenCascade) are served from `node_modules`, so it works without internet.
- **BOM import**: paste an **Onshape assembly or Part Studio link** (after an admin connects Onshape in Settings), or import a CSV export. Each row is set to **Order**, **Make** or **Skip**:
  - Part numbers that match supplier SKUs (WCP-0940, am-3402, TTB-0347, REV-21-1650, McMaster numbers, Amazon ASINs, Swyft SR-…, Last Anvil 6-digit numbers, B&B belt/pulley numbers like 300-5M-15) are matched to the exact product variant and default to **Order**, minus what's already in inventory.
  - Everything else defaults to **Make** and goes onto the manufacturing board with its material (and CAD link, from Onshape). Parts already on the board default to **Skip**.
  - Duplicate rows are combined.
- **Inventory**: shows what's on the shelf. Orders show how many you already have, and "Receive" adds an arrived order to inventory. Counts can be part of a pack: click the on-hand number and type `0.75`, `3/4` or `2 1/2`. Set a **minimum** on an item to get a low-stock warning and a one-click "Reorder low stock".
- **Approvals**: optionally require a mentor's approval for student requests, with a dollar threshold below which requests are auto-approved. Only approved parts go into carts.
- **Shipping**: when a mentor marks parts ordered, they can record the supplier order number and the tracking number. UPS, FedEx, USPS and DHL numbers become tracking links.
- **Budget**: project budget plus optional per-mechanism budgets. Shows spent, committed and remaining, by mechanism, by supplier and by month.
- **Carts**: everything marked Needed, grouped by supplier, with a **Generate cart** button for each:

  | Supplier | Adding parts | Generate cart |
  | --- | --- | --- |
  | WCP, AndyMark, The Thrifty Bot, CTRE, Redux, Last Anvil, Swerve Drive Specialties, VBeltGuys | search or paste a link | one link fills the cart (it replaces that browser's existing cart) |
  | REV, B&B Manufacturing | search (B&B: by part number) or paste a link | click "Add" once per part, all in the same tab |
  | Swyft | search or paste a link | opens each product page; add it there |
  | McMaster-Carr | paste a link | copy a list, then use "Paste part numbers and quantities" on McMaster's order page |
  | Amazon | paste a link (amazon.com, or a shared a.co link) and type the price | one link adds everything to your Amazon cart, after you confirm on Amazon |
  | Online Metals | paste a product link and type the price; the name and Part # come from the link | opens each product page; pick the length and add it there |

  Amazon and Online Metals block automated reading of their pages, so the app only reads the link and you type the price. Untick parts on **Carts** to leave them for a later order. Anyone can do this, the ticks are the same for the whole team, and each unticked part shows who left it out.

## Software

- **Software board**: a drag-and-drop board for the robot code, Backlog → To-do → In progress → Code review → Robot testing → Done (renamed and recolored under **Settings → Software → Board stages**). Each task gets a number (#17), a work type (feature, bug, PID tuning, refactor, testing, docs), a priority, a subsystem, the people working on it and reviewers.
- **Branches and pull requests**: set the project's repository under **Settings → Software → Repository** (for example `https://github.com/your-team/2027-robot-code`). Each task can then record its branch (the app suggests a name like `17-battery-voltage-dashboard`), its pull request number and state (draft, open, merged, closed) and whether checks are passing. These become links into the repository. They are typed in by hand; the app does not connect to GitHub.
- **My tasks**: the software tasks assigned to you in the open project.
- **Bugs**: every bug-type task, grouped by stage, with fixed bugs hidden until you ask for them.
- **Feature Requests**: anyone can ask for something (drive team, mentors, other subteams), with who it's for and a description. Mentors move requests through New → Under review → Accepted / Declined → Done, and an accepted request can be turned into a task on the board in one click.
- **Subsystems** (Drivetrain, Vision, Auto…) are set per project under **Settings → Software → Subsystems**.

## Everywhere

- **Undo and redo**: Ctrl+Z (Cmd+Z) undoes the last change to tasks, parts, orders, inventory, feature requests, checklists and the mechanisms, stages, suppliers and projects lists, and Ctrl+Shift+Z or Ctrl+Y redoes it. Deletes wait a few seconds before they happen, so undo brings back everything, files and photos included. Accounts, passwords, sign-in, Onshape keys and team-wide settings can't be undone.
- **Shortcuts**: `N`, `C` or `T` creates a new item on pages that have a create button, and `/` jumps to search.
- **Appearance**: light, dark or follow the computer, and a Size setting (Auto, Small, Normal, Large) under **Settings → Appearance**. Both are saved per browser, so localhost and the hosted site can look different on the same computer.
- **Backup**: admins download everything (database, photos and part files) as one `.tar` from **Settings → Backup**.

## Connecting Onshape

1. Sign in at [dev-portal.onshape.com/keys](https://dev-portal.onshape.com/keys) with an Onshape account that can open the team's robot documents.
2. Create an API key with **Read** permission only. Copy the access key and the secret key (the secret is shown once).
3. In the app, an admin opens **Settings → Onshape**, pastes both keys and clicks **Connect**. The app checks the keys with Onshape before saving them. They are stored only on the server.

## Accounts and roles

The first person to open the site creates the admin account. Admins add everyone else under **Settings → Members**.

| Role | Can do |
| --- | --- |
| Student | Request parts, import BOMs, edit or delete their own requests until ordered, update inventory counts, receive orders, untick parts on Carts, add and move software tasks, delete what they created, make feature requests and edit their own |
| Mentor | Everything a student can, plus approve/reject, change status, build carts, record order and tracking numbers, manage projects, mechanisms, budgets, board stages and approval rules, change feature request status, delete anyone's tasks |
| Admin | Everything, plus manage accounts, connect Onshape and download backups |

Passwords are stored with scrypt. Sessions last 180 days, and logins are rate-limited.

## Run it

Requires Node.js 22.13 or newer.

```bash
npm install
npm start        # or: npm run dev, which restarts when the code changes
```

Then open http://localhost:3000. Data is stored in `data/` (`parts.db` is the SQLite database; `uploads/` and `files/` hold photos and part files).

### Environment variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `3000` | Port to listen on |
| `DATA_DIR` | `./data` | Where the database, photos and part files live |
| `TRUST_PROXY` | *(unset)* | Set to `1` when running behind a reverse proxy that terminates HTTPS |
| `SETUP_CODE` | *(unset)* | If set, the first admin account can only be created by entering this code |

### Backups and moving servers

`npm run backup` writes `backup.tar` (the same file as **Settings → Backup**). To restore, or to move to a new server, put the file in the data folder as `restore.tar` and start the app: it loads the backup before opening the database, then renames the file so it only happens once.

## Deploying

`deploy/` installs the app on a Linux server as a systemd service behind Apache:

```bash
sudo ./deploy/install.sh
```

It creates a `parts` user, copies the code to `/opt/1073-parts`, keeps data in `/var/lib/1073-parts` and settings in `/etc/1073-parts/parts.env` (see `deploy/parts.env.example`; production uses port 8090), installs the `parts` service, sets up the Apache site and checks the app answers. Run it again to update: it only changes what is out of date and never overwrites data or settings. The steps are in `deploy/script/` and can be run one at a time.

Server logs: `journalctl -u parts`. Supplier catalog downloads are logged as `[catalog]`, and any store taking more than 3 seconds to answer a search as `[search]`.

## Tests

```bash
npm run test:unit   # fast, no database: pure logic, HTTP routes against an in-memory store, browser helpers
npm run test:db     # integration tests against a throwaway SQLite database
npm test            # both
npm run test:coverage
npm run test:e2e    # Playwright, in a real browser against a real server with its own temporary data
```

Unit tests live in `test/unit/` and never open `data/`. Database tests live in `test/db/` and use a temporary `DATA_DIR` for each file. End-to-end tests live in `e2e/` (see `e2e/AGENTS.md`); run `npx playwright install` once first. `AGENTS.md` explains how the code is split so logic can be tested without a database.

## Adding a supplier

Suppliers are listed in `server/suppliers.js`. A Shopify-based store only needs a new entry in `SUPPLIERS` with `platform: 'shopify'` (add `searchMode: 'catalog'` if its search endpoint is disabled), and search, variants and cart links work automatically. To check whether a store runs on Shopify, open `https://<store>/products.json` and see if it returns JSON. Add a `skuPattern` so BOM import knows which part numbers belong to it.

For search, the app downloads each Shopify store's whole catalog and keeps it for an hour, alongside the store's own search box. If a catalog is slow to download, searches use the store's search box instead of waiting.
