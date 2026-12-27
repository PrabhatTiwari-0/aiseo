# OpticGEO in five minutes

**What should I fix on my website first?** OpticGEO inspects public pages, puts problems in order and gives you a short plan you can hand to the person who edits the site. You stay in control of publishing changes.

## Your first check

1. Paste the address of a page you manage into **Check my site**. Start with a page customers depend on, such as pricing, signup or contact.
2. Read the page findings. Selecting an edit previews its potential score change. The website itself stays unchanged.
3. Choose **Show my fixes for free** and save a scan. If you only want a website check, confirm the website and brand and choose **Skip & run now**. Add questions and competitors later.
4. Open **Overview**. Select a metric for its explanation. For a wider check, open **Site audit → Site crawl, broken links & Web Vitals**. Start with 25 URLs. Look at how many destinations were actually checked.
5. Open **Action plan**. Choose one of the first three tasks. Expand it to see the evidence. Use **Show all** or filter by area for the rest. **Print or save brief** gives you the top three across all areas, even when a filter is active. Preview the brief before sharing.
6. Make the edit in your own site builder or code. Publish it and follow the check below.

## Where to go

| You want to know | Open | What to do |
| --- | --- | --- |
| Where should I start? | Overview | Read the recommended fix. A blank measurement means the data is missing. |
| Which link leads nowhere? | Site audit → Broken links | Open the source, replace its destination and rerun the crawl. A restricted page may still work for a signed-in customer. |
| Why is a page slow? | Site audit → Performance | Look for repeated delays. A second to response headers is a diagnostic clue. It includes the connection and excludes images and other page resources. |
| What are visitors experiencing? | Site audit → Web Vitals | Install the optional script on the exact website origin with appropriate consent. Compare mobile and desktop separately. The local Chrome test is a separate lab snapshot. |
| Can search tools understand a page? | Overview → Page checks | Inspect the page title, heading, image descriptions, field labels, mobile layout settings and social preview. Confirm accessibility manually too. |
| What does a readiness deduction mean? | Site audit → List or 3D | Explore crawler access, page content, structured data, the optional llms.txt guide and how clearly the page answers questions. The 3D view shows the same layers as the list. |
| How do I confirm a fix? | Action plan → Readiness fixes | Review generated snippets before using them. Mark work shipped, then verify the published page. Re-scan for fresh page findings. Re-crawl for site-wide changes. |
| Do AI assistants mention us? | AI answers | A connected engine is needed. Compare the actual question, answer, competing brands and cited pages. Example answers are demonstrations. |
| Which publisher should I follow up with? | Outreach | Review relevant sources and track your own contact attempts where your plan allows. |
| Did our work help? | Trends | Compare saved scans of the same page with comparable settings. Use scheduled checks where available. A score change alone cannot tell you whether sales improved. |
| What can I share? | Action plan or sharing controls | Print the short brief for a meeting. A public scorecard can be opened by anyone with the link until you stop sharing. Keep raw exports private. |

## Three numbers worth understanding

**Readiness** scores how easily tools can access and interpret the submitted page. **AI visibility** reflects the questions actually tested with connected engines. **Crawl coverage** counts checked destinations against the ones discovered. None of these measures revenue or guarantees that the site will rank.

For visitor speed, LCP measures when the main content appears, INP measures how quickly the page responds to input and CLS measures unwanted movement. The 75th percentile means three quarters of observations were at or below that value. No interactions can mean no INP.

## Example

A pricing page links to a deleted signup form. Start by updating the link and confirming the form works on a phone. Run the crawl again. Once customers can sign up, improve the pricing heading and description. Use your analytics to check completed signups separately.

## Compare checks and monitor a site

1. Sign in, open a saved scan and choose **Trends**. **Before and after** matches the same website address under your account. Different paths and query strings have separate histories. The example workspace is read-only.
2. Choose **Page scans** for readiness, crawler access, search metadata and page checks. Choose **Site crawls** for link destinations, server errors, page flags and response times. If the list is empty, complete a crawl in **Site audit** first.
3. Select the earlier and later checks. By default you see the latest two. **Download comparison** saves a text report. Check for sensitive URLs and query parameters before sharing it.
4. Choose **Start weekly monitoring**. If authorized, tick **Include up to 25 site URLs** to follow internal links on each weekly run. You can change this choice later. The first scheduled check is due in seven days and uses one scan from your plan. The app checks for due work about every five minutes while the API is running.
5. Check **Overview** for unread alerts across your account. Open an alert for the relevant check or mark it read. Trends shows the latest run status and next scheduled time. **Stop monitoring** cancels future checks and weekly emails. Saved results remain available.

### How to interpret the changes

- **Regressions** were working or scored higher before. Review these first.
- **New findings** may reflect a newly discovered URL or a check that had no previous result.
- **Improved** means a check passed, a score component went up or a previously failing destination responded successfully.
- **Still open** means both checks found a problem.
- **Unverified** means there is not enough evidence to call something fixed. A page omitted from a smaller crawl belongs here.
- **Page details changed** shows edits to titles, search descriptions, canonical addresses and redirect destinations. An edit alone does not trigger an alert.

Timing changes must cross one second to response headers and differ by at least 300 ms. Treat a single change as a reason to retest. These server timings are separate from visitor Web Vitals. AI mention counts are excluded from regression alerts.

The comparison view retains up to 26 checks of each type per address. When upgrading, it imports saved scans and the latest available crawl for each scan. Previously overwritten results cannot be reconstructed. Deleting a scan also deletes its observations.

The site checks and private alerts work without AI or email keys. To receive a weekly email summary, configure SMTP or an existing email provider and turn on the schedule’s email option in Settings. Nothing is sent by default. Keep the API running with a persistent database for unattended checks. If the server is offline, the next scheduler cycle processes an overdue check once.

## Manage websites and track fixes

Choose **Websites** in the workspace sidebar or **More → Websites** on mobile. **Add website** opens the scan form. Each saved address appears under its host, with a separate readiness history for each page. The change shows points gained or lost since the previous scan of that address. Search by brand or address and filter for unread alerts or monitoring status.

1. Choose **Track fixes** to see page checks, crawler access issues, crawl findings and broken destinations. Page scans and crawls have separate evidence and can show the same issue.
2. Choose **In progress** while working, then **Marked fixed** after publishing the repair.
3. Use **Rescan** for a page check or **Site audit** to repeat a crawl. Matching scheduled checks also count. A passing result verifies the fix automatically. A failed result reopens it. **Not rechecked** means the latest run did not provide evidence for that check.

The tracker uses the last 26 retained checks of each type. Deleting a scan removes its evidence and attached status changes. Only the account that owns the scan can view and update this list.
