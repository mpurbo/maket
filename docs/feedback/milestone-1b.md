
## Unexpected Proposal 2

What I did:
1. After sending a request for the first time (from CLI), I opened the dashboard.
2. In the dashboard, I chose "In memory"
3. I click on the part "Notes service" and it shows a list of services (Add a note, List all notes). This is expected.
4. Then I press "Request changes" and enter this in the text box: "Add "Remove a note" feature."
5. I was expecting it'd "add a new feature to the previous request, i.e adding remove a note in addition to add a note and list notes). If this is not what "Request change" is, for example, if it's supposed to replace the previous request, then the button probably shoud say "Replace change".
6. Anyway, Then I click on the part "Notes service" again, I was expecting it to show 3 features now (add a note, list all notes, and remove a note). But it still shows only 2 original features. 

## What milestone 2 should do with this

- "Request changes" adds to the request and does not replace it. Keep it like this.
- The simulated agent returned a prepared result, so the text could not change proposal 2. With the simulated agent, say next to the text field that the text does not change the proposal.
- Repeat these steps in the run with the real agent. Proposal 2 must then show the new feature "Remove a note" in the parts that it concerns.
