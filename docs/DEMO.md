# Demo · a delayed payout receipt

[Watch the 45-second captioned recording](demo/incident-workflow.mp4). It starts after sign-in and follows Sam Roy, a synthetic engineer, through a delayed receipt batch. The browser uses the built React app, Express and a freshly seeded, isolated MongoDB database. Captions run below the application viewport. The recording has no audio.

| Time | What to do in the local app | What to look for |
| --- | --- | --- |
| 0:00 | Open **Overview**. | Five seed reports span all five statuses. Four are active. One resolution contributes 40 minutes to the mean. |
| 0:05 | Choose **Report incident**. Enter “Payout receipts delayed”, describe the receipt backlog, select **Payout worker** and **High**, leave the assignee empty, then create. | The new Open report has one event. The detail page asks for an owner before investigation. |
| 0:12 | Choose **Assign engineer**, select **Sam Roy** and save. | The timeline records the assignment from None to Sam Roy. |
| 0:16 | Add initial context and choose **Move to Investigating**. | Sam owns the incident. A third event records the start of the investigation. |
| 0:21 | Record “A stalled worker is holding the receipt queue.” Move to **Identified**. | The cause appears in the timeline under the actor and time. |
| 0:26 | Record “Worker restarted. Watching queue depth and receipt delivery.” Move to **Monitoring**. | The investigation now has a mitigation and an observable recovery signal. |
| 0:31 | Record “Queue drained. Two consecutive batches delivered all receipts.” Move to **Resolved**. | The incident closes with a resolution time and recovery evidence. |
| 0:36 | Reload detail and read the **Activity timeline**. | All six events persist. The most recent event contains the recovery note. |
| 0:40 | Return to **Overview**. | Four incidents remain active. The resolved count rises from one to two and the mean now includes the newly closed report. |

For a live walkthrough, follow the [local setup](../README.md#run-locally) and sign in with the seeded engineer account and its privately configured password. Counts above describe a fresh seed. Rerunning the seed preserves earlier demonstrations.

**A design decision to explain.** If two responders start from revision 4, the losing edit cannot silently overwrite a resolution. The backend suite held a real transaction after its first read, let another request commit, and observed the losing callback reread revision 5. The rejected write added zero history entries. [Race and rollback evidence](TESTING.md#phase-2-runtime-results--december-10)
