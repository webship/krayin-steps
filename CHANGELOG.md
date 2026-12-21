# Changelog

## 2.0.1 (2026-12-21)

- Every wait follows the webship-js steps standard (#3): no sleep, no hand-made poll loop (webship-js's `eventually`),
  no length written in the code (webship-js's `waitBudget`, `worldParameters.timeouts`), no swallowed wait, no
  synthetic `change` event (a date field is left with Tab, as a person leaves it), pages opened with `gotoUrl`,
  clicks with `clickLocator`, fields filled with `fillLocator` and boxes ticked with `setChecked`. A step that runs a
  whole flow is bounded by the new `worldParameters.crm.flowWait` (seconds; `WEBSHIP_CRM_FLOW_WAIT`) instead of a step
  time limit written in the code, and the mail check by `crm.mailWait` (`WEBSHIP_CRM_MAIL_WAIT`). Without them the
  waits default to webship-js's lengths (step 10 s where this pack waited 15 s): set `timeouts.step` to 15000 for the
  old length. Every step phrase is unchanged.

## 2.0.0 (2026-12-20)

- First release: step definitions for sales sites made with Krayin CRM 2.2: the session, roles and access, lists and
  record forms, leads on the pipeline board (stages, won and lost), persons, organizations, products and quotes,
  activities (notes, calls, meetings), mail and the mail catcher, and the settings (pipelines and stages, users, roles
  and permissions, groups, attributes, web forms). Proven on release 2.2.8 with the made-up records of `site/`, on
  Node.js 24 and 26.
