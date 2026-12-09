# Westpac EDS Authoring POC

Proof of concept comparing DA.Live and SharePoint document authoring for Adobe
AEM Edge Delivery Services (EDS).

## Scope

- Provision authoring access and configure each content source.
- Author comparable foundation pages with headings, text, images, links/CTAs,
  sections, metadata, and the same sample EDS block.
- Validate authoring, preview, publication, updates, and republication.
- Document configuration, permissions, operational ownership, and author workflows.

## Workstreams

| Workstream | Jira stories |
| --- | --- |
| DA.Live access, configuration, sample page, and lifecycle | [WUP-10397](https://jira.srv.westpac.com.au/browse/WUP-10397), [WUP-10398](https://jira.srv.westpac.com.au/browse/WUP-10398), [WUP-10399](https://jira.srv.westpac.com.au/browse/WUP-10399), [WUP-10400](https://jira.srv.westpac.com.au/browse/WUP-10400) |
| SharePoint technical account and content location | [WUP-10401](https://jira.srv.westpac.com.au/browse/WUP-10401), [WUP-10402](https://jira.srv.westpac.com.au/browse/WUP-10402) |
| SharePoint EDS integration and Sidekick | [WUP-10403](https://jira.srv.westpac.com.au/browse/WUP-10403), [WUP-10404](https://jira.srv.westpac.com.au/browse/WUP-10404) |
| SharePoint sample page and lifecycle | [WUP-10405](https://jira.srv.westpac.com.au/browse/WUP-10405), [WUP-10406](https://jira.srv.westpac.com.au/browse/WUP-10406) |

## Branches

- `main`: baseline and reviewed changes.
- `develop`: integration branch for POC implementation.
- Create feature branches from `develop` and submit pull requests.

## Setup prerequisites

1. Confirm EDS project ownership, repository integration, and configuration access.
2. Agree separate content-source/site configurations for the two authoring paths;
   do not assume Git branches isolate content sources.
3. Provision DA.Live access and the SharePoint technical identity, site/library,
   author permissions, and required integration consent.
4. Arrange AEM Sidekick availability for SharePoint authors.
5. Agree the shared sample block and page content for a consistent comparison.
6. Record preview/live URLs and configuration references once provisioned.

## Current status

Repository bootstrap only. No EDS runtime, authoring integration, content-source
configuration, or deployment has been provisioned by this initial commit.

Do not commit credentials, tokens, cookies, or confidential customer content.
