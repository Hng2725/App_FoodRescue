# FoodRescue Campus — Interactive Mobile-App Demo Design

> Tài liệu lịch sử về bản demo tĩnh tháng 10/2026. Xem [kế hoạch app React Native](../../plans/README.md) để biết phạm vi triển khai hiện tại.

**Date:** 2026-10-12  
**Status:** Approved in conversation; awaiting written-spec review

## 1. Purpose

Build a browser-based interactive prototype of the FoodRescue Campus mobile app. The prototype must be quick to open from a link, look and behave like a mobile application, and cover the complete MVP experience for students, store owners, and administrators.

The prototype is intended for product review and demonstrations. It does not connect to the production backend, process real payments, upload private documents, or invoke device APIs. It uses realistic seeded data and browser-local state to demonstrate connected workflows across roles.

## 2. Product principles

- Use concise Vietnamese copy and rely on familiar icons, imagery, status chips, and hierarchy.
- Keep one primary action per screen and place important actions within easy thumb reach.
- Use a blue-first visual identity with generous whitespace and accessible contrast.
- Make critical time, inventory, verification, subscription, and order states visible at a glance.
- Let reviewers reach every screen without performing a long sequence of prerequisite actions.
- Preserve a realistic end-to-end path in which actions from one role appear for related roles.

## 3. Delivery format

The deliverable is a responsive website presented as a mobile app:

- On a phone-sized viewport, the interface fills the screen.
- On desktop, the app appears inside a centered mobile device shell.
- A separate desktop demo controller provides role switching, a searchable screen directory, scenario selection, and a reset action.
- The controller is not part of the simulated production app and is collapsed or moved into a discreet developer panel on small screens.
- The final demo is published as a private Site and returned as a link.

## 4. Visual system

### Color

- Primary blue: `#0878D1`.
- Deep blue for headings and selected navigation: `#075A9C`.
- Pale blue surface: `#EAF6FF`.
- App background: a near-white blue tint such as `#F6FAFD`.
- Success: green; warning/expiring: amber; error/cancelled: red; inactive: neutral gray.

Status colors are always paired with text or an icon so color is not the sole indicator.

### Typography and spacing

- Use a clean Vietnamese-capable sans-serif system stack.
- Use a compact type scale with strong contrast between page titles, prices, labels, and metadata.
- Prefer short labels and progressive disclosure over explanatory paragraphs.
- Use comfortable touch targets of at least 44 CSS pixels.
- Use rounded cards and controls, soft shadows, and consistent 8-point spacing increments.

### Imagery and components

- Food offers use prominent photographic thumbnails.
- Price, remaining quantity, pickup window, and distance are prioritized on offer cards.
- Reusable components include the app header, bottom navigation, cards, status chips, search, filter chips, bottom sheets, segmented controls, empty states, alerts, toasts, and confirmation dialogs.
- Dashboards emphasize counts, short task queues, and status summaries rather than complex charts.

## 5. Global navigation and shared screens

The prototype starts with a lightweight splash and a demo entry experience. Reviewers can use the app normally or jump directly from the demo controller.

Shared screens and states:

1. Splash/session check.
2. Welcome and role selection.
3. Sign in.
4. Student registration.
5. Store registration.
6. Forgot password.
7. Reset-password confirmation.
8. Notification center with read/unread states.
9. Profile view and edit.
10. Change password.
11. App permissions for location, camera, and notifications.
12. Location fallback using province/city and district selection.
13. Offline banner and offline full state.
14. Session-expired dialog.
15. Loading, empty, server-error, and retry states.

Role-specific navigators are entered automatically after the simulated sign-in. Each role uses no more than five bottom-navigation destinations; infrequent features are grouped under a More/Profile destination.

## 6. Student experience

### Navigation

Primary destinations: Home, Search, Orders, Notifications, Profile.

### Verification and onboarding

- Student information form: school, student ID, and sample student-card upload.
- Verification status variants: draft, pending, approved, and rejected.
- Rejected state includes the rejection reason and a resubmission action.
- Unverified students may browse offers but encounter a clear verification gate when attempting to reserve.

### Discovery

- Home sections: nearby meals, ending soon, lowest prices, and top-rated stores.
- Search by dish or store name.
- Filter bottom sheet: 1/3/5/10 km distance, price range, pickup time, and in-stock only.
- Search results with list/map-style toggle where the map is a lightweight visual simulation.
- Store detail with rating, address, active offers, and a simulated directions action.
- Offer detail with image gallery, original and discounted prices, remaining quantity, description, ingredients, allergy warning, pickup window, cancellation deadline, and store summary.

### Reservation and order lifecycle

- Quantity selector.
- Order review with “Pay at pickup” as the fixed payment method.
- Reservation success screen.
- Orders segmented by active, completed, and cancelled/no-show.
- Order detail timeline covering reserved, ready, picked up, cancelled by student, cancelled by store, and no-show.
- Cancellation confirmation before the deadline and a blocked-cancellation state after the deadline.
- “I received my order” action available only during the pickup window.
- Post-pickup store rating with one-time submission behavior.
- Offer/store report form and confirmation.

### Student scenarios

- Verified student with an active reservation.
- Pending and rejected verification profiles.
- Offer with one serving left and sold-out behavior.
- Ready-for-pickup notification.
- Cancellation inside and outside the valid deadline.
- Completed and no-show orders.

## 7. Store-owner experience

### Navigation

Primary destinations: Dashboard, Offers, Orders, Notifications, More.

### Verification and subscription

- Store profile form with name, description, phone, address, simulated GPS, and sample proof upload.
- Store verification status variants: draft, pending, approved, and rejected.
- Monthly-plan overview.
- Bank-transfer instructions and simulated proof upload.
- Subscription states: pending, active, rejected, and expired.
- Publishing is visibly blocked when the store is unverified or the subscription is not active; draft creation remains available.

### Dashboard

- Active offers.
- Orders today.
- Reserved servings.
- No-show count.
- Compact “needs attention” queue for new orders, low stock, and an expiring subscription.

### Offer management

- Offer list segmented by published, draft, and ended/cancelled.
- Create/edit offer form with sample multi-image picker, title, description, ingredients, allergy warning, original price, discounted price, quantity, sales start, and pickup window.
- Validation feedback for invalid price, zero quantity, invalid time range, and quantity below the number already reserved.
- Offer preview.
- Publish, hide, and cancel actions with confirmation.
- Existing reserved orders remain visible when the subscription expires.

### Order management

- Orders grouped by offer and pickup window.
- Filters for reserved, ready, picked up, cancelled, and no-show.
- Order detail with student-safe summary and status history.
- “Ready for pickup” action that updates the linked student scenario.
- Order history and simple totals.

### Store scenarios

- Approved store with active subscription.
- Pending/rejected store verification.
- Pending/rejected/expired subscription.
- Draft offer, published offer, sold-out offer, and cancelled offer.
- New reservation, cancelled reservation, ready order, and no-show.

## 8. Administrator experience

### Navigation

Primary destinations: Dashboard, Approvals, Reports, Users, More.

### Dashboard and queues

- Summary cards for users, stores, live offers, orders, and active subscriptions.
- Approval queue counts for students, stores, and subscriptions.
- Report queue and recent administrative actions.

### Approvals

- Student-verification list and detail with a temporary sample card image.
- Store-verification list and detail with sample supporting documents.
- Subscription-request list and detail with sample transfer evidence.
- Approve action with confirmation.
- Reject action requires a non-empty reason and immediately updates the relevant role’s state.
- Subscription activation shows a 30-day active period beginning at approval.

### Moderation and account management

- User/store directory with active and suspended states.
- Suspend and restore actions with confirmation.
- Report list and report detail.
- Hide-violating-offer action.
- Resolve/dismiss report actions.
- Basic audit log for approvals, rejections, suspensions, restorations, and content hiding.

### Admin scenarios

- Pending student, store, and subscription approvals.
- A rejected request requiring a reason.
- Active and suspended accounts.
- Open and resolved reports.
- A flagged offer that can be hidden.

## 9. Cross-role demo behavior

The demo uses one seeded in-browser domain state shared across all roles:

1. Admin approval changes the student/store verification shown in that role.
2. Admin subscription activation enables store publishing.
3. Publishing an offer makes it available in student discovery.
4. A student reservation reduces offer inventory and creates a store order.
5. A store marks an order ready, producing a student notification and updated timeline.
6. A student confirms pickup, changing the order to completed and unlocking rating.
7. Valid cancellation restores inventory; late cancellation is rejected.
8. Scenario controls can force a no-show, expiration, offline state, or server error for demonstration.

State is saved in `localStorage`. “Reset demo” restores the canonical seed. Real credentials and sensitive documents are never collected.

## 10. Interaction behavior

- Page changes use short slide/fade transitions.
- Successful mutations show a concise toast and update affected counters or lists immediately.
- Destructive or irreversible-looking demo actions require confirmation.
- Bottom sheets are used for filters, quantity, compact selections, and confirmations.
- Desktop keyboard users can navigate controls, close overlays with Escape, and see a clear focus ring.
- The browser Back action and in-app Back control behave consistently.

## 11. Architecture

Use a buildless static Site unless implementation reveals a concrete limitation. The app is organized into small modules even if compiled without a framework:

- `index.html`: application shell and semantic landmarks.
- `styles.css`: tokens, responsive layout, reusable components, screen transitions, and accessibility states.
- `data.js`: canonical seed data and scenario definitions.
- `state.js`: local state, persistence, mutations, and reset behavior.
- `screens/` or logically separated screen modules: shared, student, store, and admin renderers.
- `app.js`: router, role switcher, demo controller, events, and cross-role orchestration.
- `assets/`: optimized food and document-placeholder imagery.

The router uses URL hashes so individual screens can be opened and refreshed directly. Screen definitions include a role, title, navigation placement, render function, and optional scenario prerequisites. The demo controller reads this registry to guarantee every screen is reachable.

## 12. Error and edge-state handling

- Unknown hashes route to the current role’s home screen.
- Corrupted or incompatible stored state resets safely to seed data.
- Simulated mutations prevent duplicate submissions while pending.
- Invalid forms show field-level errors and move focus to the first invalid field.
- Offline and server-error scenarios never silently discard a user action.
- Empty queues and lists use purposeful empty states with a single recovery action.

## 13. Accessibility and responsive behavior

- Semantic buttons, labels, headings, dialogs, and status announcements.
- Text and controls meet practical contrast and touch-target expectations.
- Important images include alternative text; decorative images do not create noise.
- Layout works from small phone widths through desktop presentation mode.
- Content does not rely on hover and does not require horizontal page scrolling.
- Reduced-motion preference disables nonessential transitions.

## 14. Validation

Before publication:

- Verify every registered screen is reachable from navigation or the demo directory.
- Walk through the mandatory cross-role acceptance flow from approval through rating.
- Verify rejected, expired, sold-out, late-cancellation, no-show, offline, empty, and server-error scenarios.
- Check that reset restores canonical data.
- Check browser refresh and direct hash links.
- Check responsive layout at representative phone and desktop widths.
- Run static/build validation required by the Site workflow.
- Confirm the published deployment reaches a terminal success state and return its URL.

## 15. Out of scope

- Production authentication, APIs, database, real-time services, or push delivery.
- Real camera, GPS, maps, file uploads, private signed URLs, or payments.
- Advanced revenue analytics, data exports, bulk administration, marketing campaigns, or system configuration.
- Android/iOS builds and changes to the existing React Native entry point.

