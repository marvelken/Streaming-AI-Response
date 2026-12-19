export type Ticket = { id: string; customer: string; subject: string; body: string };

export const tickets: Ticket[] = [
  {
    id: 'T-1001',
    customer: 'Dana Whitfield',
    subject: 'Charged twice for annual plan',
    body: `Hi, I upgraded our workspace from the monthly Team plan to the annual plan on Tuesday morning, and when I checked our company card statement today I can see two separate charges of $1,188 from you, both dated the same day, about four minutes apart. The billing page in the app only shows one invoice, so I have no idea where the second charge came from. Our finance team has flagged it and they want it resolved before the end of the month because it pushes our software budget over the approved limit. I tried the chat widget twice but it just kept sending me to help articles about changing plans, which is not my problem. I need one of those charges refunded, and I would like written confirmation that the annual plan is active and that we will not be charged the monthly fee again next month. Please treat this as urgent, we have been customers for three years.`,
  },
  {
    id: 'T-1002',
    customer: 'Marcus Oyelaran',
    subject: 'CSV export missing rows since last update',
    body: `Since your release last Thursday, the CSV export from the Reports page is cutting off our data. We run a weekly export of all closed orders, normally around 14,000 rows, and this week the file stopped at exactly 10,000 rows with no warning. I ran it three more times with the same result, and I tried Chrome and Firefox in case it was a browser issue. The on-screen report still shows the correct total, so the data is there, it just does not make it into the file. We feed this export into our accounting system every Monday, and this week our reconciliation was off by several thousand dollars before anyone noticed the file was short. That cost my team most of a day. Can you confirm whether a row limit was added on purpose? If it was, it needs to be documented and the export should at least tell us it is truncated. If it is a bug, when will it be fixed?`,
  },
  {
    id: 'T-1003',
    customer: 'Priya Natarajan',
    subject: 'Locked out after enabling two-factor login',
    body: `I enabled two-factor authentication on my account yesterday using the authenticator app option. Everything worked for the first login, but this morning my phone was replaced under warranty and the authenticator app did not transfer my codes. Now I cannot log in at all. When I click the link for backup codes, the page says I never generated any, which may be true because the setup screen did not make it obvious that I should. I am the only admin on our account, so nobody else on my team can reset this for me, and we have a client presentation tomorrow that depends on dashboards stored in your product. I can verify my identity however you need: I can reply from the account email, give you the last four digits of the card on file, or confirm recent invoice numbers. Please help me regain access today and tell me how to avoid this in future.`,
  },
  {
    id: 'T-1004',
    customer: 'Tomasz Brenner',
    subject: 'Mobile app crashes when uploading photos',
    body: `Our field technicians use your mobile app to attach photos to inspection reports, and for the past week the app crashes every time someone tries to upload more than two photos at once. It happens on three different Android phones, all on the latest version of the app from the Play Store. A single photo uploads fine, but selecting several from the gallery closes the app immediately and the draft report is lost, including all the notes the technician already typed. My team has started taking photos one at a time, which turns a five minute task into twenty minutes, and two technicians have simply stopped attaching photos, which breaks our compliance process. I have attached a screen recording from one of the phones. We did not have this problem before the update on the 3rd. Is there a known issue, and is there a way to roll back to the previous version until it is fixed?`,
  },
  {
    id: 'T-1005',
    customer: 'Elena Kowalczyk',
    subject: 'Cancellation request ignored, still billed',
    body: `I asked to cancel our subscription on the 2nd of last month through the account settings page. I got an on-screen message saying the cancellation was scheduled for the end of the billing period, but I never received a confirmation email. This month we were billed again for $249, and the account still shows as active with all five seats. I contacted support by email ten days ago and have not heard back, apart from an automatic reply with a ticket number. This is frustrating because we moved to a different tool specifically to cut costs, and now we are paying for both. I would like the latest charge refunded in full, the subscription closed immediately, and a confirmation email sent to me and to our accounts address. I would also like to know why the original cancellation did not go through, because I do not want this to happen to anyone else on our team who manages other accounts with you.`,
  },
];

export const ticketById = (id: string) => tickets.find((t) => t.id === id);
