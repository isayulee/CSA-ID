export type LegalSection = { heading: string; paragraphs?: string[]; items?: string[] };

export type LegalDocument = {
  title: string;
  version: string;
  effectiveDate: string;
  sections: LegalSection[];
};

/** The Terms version a User accepts before publishing (`profiles.terms_version`). Change it whenever the Terms change. */
export const TERMS_VERSION = "2026-12-04";

export const PRIVACY_VERSION = "2026-12-04";

const OWNER_PLACEHOLDER = "[OWNER:";

/** True while the owner still has facts to fill in; the page then says the text is not in force. */
export function hasOwnerPlaceholders(document: LegalDocument): boolean {
  return JSON.stringify(document).includes(OWNER_PLACEHOLDER);
}

const OPERATOR = "the Adviser Desk team (Yuan Miguel Rubio, Lee and Isaac), students of Mapúa University";
const CONTACT = "isayulee@gmail.com";

export const TERMS: LegalDocument = {
  title: "Terms of Use",
  version: TERMS_VERSION,
  effectiveDate: "2026-12-04",
  sections: [
    {
      heading: "About these Terms",
      paragraphs: [
        `Adviser Desk gives each User a Profile: a public page at a permanent address that can also be opened from an NFC Card. Approved Peer Advisers also use its private Portal. Adviser Desk is run by ${OPERATOR} ("we", "us").`,
        "These Terms apply whenever you sign in or use the service. By continuing past the sign-in page, you agree to them and to the Privacy Policy. If you do not agree, do not sign in.",
      ],
    },
    {
      heading: "Who may use Adviser Desk",
      paragraphs: [
        "You must be at least 18 years old. You sign in with a Google account whose email address Google has verified. Each User has one Profile.",
        "The Portal is only for Peer Advisers and Administrators approved by the organization that uses it. Signing in does not give you Portal access.",
      ],
    },
    {
      heading: "Your Profile",
      paragraphs: [
        "You are responsible for everything you put on your Profile: your name, role, bio, photos, Social Links, and any evaluation form link. Only publish what is true and what you have the right to share.",
        "We do not check anyone's identity. A Profile shows no verification badge, and visitors see a note that its content comes from its User.",
        "Your Draft Profile is visible only to you. When you publish, anyone with the address of your Published Profile can see it, whether they open it from a link, a QR code, or an NFC Card. We ask search engines not to list Published Profiles, but we cannot stop people from sharing the address. A change can take up to 60 seconds to appear everywhere. Unpublishing removes public access right away.",
        "The Slug you choose is permanent. It cannot be changed, and it is never given to anyone else, even after you delete your Profile, so an old NFC Card can never open someone else's page.",
      ],
    },
    {
      heading: "NFC Cards",
      paragraphs: [
        "We do not make, sell, register, or manage NFC Cards. A card holds only the address of your Published Profile, and you write it yourself with a phone app.",
        "While the service uses a temporary web address, keep your card rewritable. If the address changes, you will need to write the new one to your card.",
      ],
    },
    {
      heading: "What you must not do",
      paragraphs: ["You must not use a Profile, a Social Link, the Portal, or any other part of Adviser Desk for:"],
      items: [
        "Impersonation: pretending to be another person or organization, or suggesting you speak for someone when you do not.",
        "Malicious links: links to malware, phishing, scams, or sites that try to trick or harm visitors.",
        "Illegal material: anything that is unlawful to publish, share, or link to.",
        "Harassment: threatening, bullying, stalking, or abusing anyone, or sharing someone's personal information to target them.",
        "Infringement: content that violates someone else's copyright, trademark, privacy, or other rights.",
      ],
    },
    {
      heading: "Keeping the service working",
      paragraphs: ["You must also not:"],
      items: [
        "Try to get into another User's Profile or data, or into parts of the service you have not been given access to.",
        "Probe, overload, or work around the service's security, rate limits, or human checks.",
        "Use automated tools to collect data from the service.",
        "Send false or repeated Abuse Reports to get a Profile taken down.",
      ],
    },
    {
      heading: "The Portal",
      paragraphs: [
        "If you are an approved Peer Adviser, the Portal shows you Advising Requests, including the contact details of the advisee who asked for help. Use those details only to arrange and hold that advising session. Do not copy them anywhere else or share them with anyone outside the Portal.",
        "When you add a Teaching Kit, a Kit Draft, a file, a note, or a Task, you confirm you have the right to share it. Other Peer Advisers and Administrators can read it, and Administrators review Kit Drafts before other Peer Advisers see them.",
        "An Administrator can remove your Portal access at any time. Content you added to shared Teaching Kits, Advising Requests, and Projects stays in the Portal after your access ends or you delete your Profile, without your name attached.",
      ],
    },
    {
      heading: "Your content",
      paragraphs: [
        "You keep whatever rights you have in what you add. You let us store, copy, resize, and show it as needed to run Adviser Desk: your Published Profile to the public, and Portal content to Peer Advisers and Administrators. This permission ends for your Profile when you delete it, except for copies already in short-lived caches.",
      ],
    },
    {
      heading: "Reports, suspension, and removal",
      paragraphs: [
        "Anyone can report a Published Profile with the report link on its page. An Administrator reviews each Abuse Report.",
        "If a Profile breaks these Terms, an Administrator may suspend it, which takes it off the public web, and may remove its photos. A suspended Profile keeps its Slug. Every action an Administrator takes is recorded with a reason.",
        "We may also suspend a Profile or end access to the Portal to protect other people or the service, or when the law requires it.",
      ],
    },
    {
      heading: "A free service with no guarantee",
      paragraphs: [
        "Adviser Desk is free. It runs on free hosting plans with daily limits, so parts of it can stop working for a while, for example new uploads when a storage limit is reached. We do not promise that it will always be available, fast, or free of errors, and we may change or stop it.",
        "Adviser Desk is provided \"as is\" and \"as available\". To the extent the law allows, we are not responsible for losses that come from using it, from it being unavailable, or from content other users add. Nothing in these Terms limits any right the law says you always have, or our responsibility for our own fraud or bad faith.",
      ],
    },
    {
      heading: "Leaving",
      paragraphs: [
        "You can export your data or delete your Profile at any time from your dashboard. The Privacy Policy explains what deletion removes and what stays.",
      ],
    },
    {
      heading: "Changes to these Terms",
      paragraphs: [
        "When these Terms change, we publish a new version with a new version number and date on this page. You will be asked to accept the new version before you can publish again. Your current Published Profile stays up until then.",
      ],
    },
    {
      heading: "Governing law",
      paragraphs: ["These Terms are governed by the laws of the Republic of the Philippines. Any dispute that cannot be settled by talking first goes to the proper courts of Manila."],
    },
    {
      heading: "Contact",
      paragraphs: [`Questions about these Terms: ${CONTACT}.`],
    },
  ],
};

export const PRIVACY: LegalDocument = {
  title: "Privacy Policy",
  version: PRIVACY_VERSION,
  effectiveDate: "2026-12-04",
  sections: [
    {
      heading: "Who we are",
      paragraphs: [
        `Adviser Desk is run by ${OPERATOR} ("we", "us"). This policy explains what the service keeps about you, why, where, for how long, and how to get a copy or delete it.`,
        "We do not sell your data, show ads, or use analytics or tracking cookies.",
      ],
    },
    {
      heading: "What we keep when you sign in",
      paragraphs: ["You sign in with Google. We ask Google only for your basic profile and email address, and we keep:"],
      items: [
        "Your Google account ID, which is how we recognize you.",
        "Your email address and the name on your Google account. We update the name each time you sign in.",
        "When you created your User, and when you confirmed you are at least 18.",
      ],
    },
    {
      heading: "Sign-in cookies",
      paragraphs: [
        "When you sign in, your browser gets a cookie with a random sign-in token. We keep only a scrambled (hashed) copy of the token and its expiry time, never the token itself. A sign-in lasts 30 days and is renewed while you keep using it. Signing out deletes it.",
        "During sign-in, short-lived cookies protect the step where Google sends you back. We never store your Google password or any Google access token.",
      ],
    },
    {
      heading: "What you add to your Profile",
      items: [
        "Your display name, role title, bio, colors, Social Links, and evaluation form link.",
        "Your student number, if you add it. It is public only if you choose to show it, or if your Profile uses the shared evaluation form, which receives it in the form link.",
        "Your photo and background image. We resize and re-save each upload and remove its hidden details (such as camera and location data). We never keep the original file.",
        "Which version of the Terms you accepted, and when.",
      ],
      paragraphs: ["We keep what you enter on your Draft Profile, and a separate copy of what you publish:"],
    },
    {
      heading: "Abuse Reports",
      paragraphs: [
        "If you report a Profile, we keep the reason, the details you write, the Profile's Slug, and the time. We do not ask for your name.",
        "To check that a report comes from a person, Cloudflare Turnstile runs a check in your browser and receives your IP address. We keep your IP address for 60 seconds to limit how often reports can be sent, and then it is deleted.",
      ],
    },
    {
      heading: "The Portal",
      paragraphs: [
        "If you are an approved Peer Adviser, we also keep your Campus, the Courses you tutor, the hours you are available, any officer position, and what you add: Kit Drafts and files, notes on Advising Requests, and Projects and Tasks.",
        "Advising Requests come from the organization's own request form, not from Adviser Desk. For each request we keep the advisee's full name, student number, program and year, email address, school email address, Campus, Course, topic, number of attendees, and the days and times they are free. Advisees never sign in. Only Peer Advisers and Administrators can see these details.",
        "The Notify on Teams button opens Microsoft Teams in the Peer Adviser's own browser with a message filled in. Adviser Desk sends no message and keeps no record of it.",
      ],
    },
    {
      heading: "Service logs",
      paragraphs: [
        "Like most websites, our hosting provider, Cloudflare, records basic details of each request, such as the time, the page asked for, the IP address, and the browser. We use these logs only to find and fix errors and abuse. We keep these logs for up to 7 days.",
      ],
    },
    {
      heading: "How we use your data",
      items: [
        "To sign you in and keep you signed in.",
        "To show your Published Profile to the people who open it.",
        "To run the Portal, including suggesting which Peer Adviser fits an Advising Request. Suggestions are worked out when the page opens and are not stored.",
        "To review Abuse Reports, keep the service secure, and stop misuse.",
      ]
    },
    {
      heading: "Who can see it",
      items: [
        "Anyone with the link: your Published Profile.",
        "Only you: your Draft Profile and your email address.",
        "Peer Advisers and Administrators: Portal content, and the Directory, which shows each Peer Adviser's name, position, and Published Profile link.",
        "Administrators: what they need to review reports and run the service. Every action they take is recorded.",
        "Service providers: Cloudflare hosts the service and stores its data. Google handles sign-in.",
      ]
    },
    {
      heading: "Where your data is stored",
      paragraphs: [
        "Everything is stored with Cloudflare: sign-in and Profile details in its D1 database, and images and Teaching Kit files in its Workers KV storage.",
        "We store your data with Cloudflare, which runs servers in many countries. We do not choose the country. Your data may be stored or processed outside the Philippines. Google, which handles sign-in, also processes data outside the Philippines. We use these providers because they commit to protecting data, and we send them only what the service needs.",
      ],
    },
    {
      heading: "How long we keep it",
      items: [
        "Your User and Profile: until you delete them.",
        "Sign-ins: 30 days from last use, or until you sign out.",
        "Replaced photos: deleted when you upload a new one, or at your next publish or unpublish if your Published Profile still showed the old one.",
        "Your Slug: kept forever as a reserved word, without anything else about you, so it is never reused.",
        "IP addresses used to limit reports: 60 seconds.",
        "Abuse Reports: kept for as long as the service runs, so we can spot repeated abuse. A report holds the reason, the details written, the Profile's Slug and the time, and never the reporter's name or IP address. You can ask us to delete a report about you at isayulee@gmail.com.",
        "Records of Administrator actions: kept permanently, because they cannot be edited or deleted.",
        "Advising Requests and advisee contact details: kept while the service runs, so Peer Advisers and Administrators can follow up and report on advising. An advisee can ask at isayulee@gmail.com to have their details corrected or removed.",
        "Teaching Kit files that were uploaded but never used: deleted after about a day.",
      ]
    },
    {
      heading: "Get a copy or delete your data",
      paragraphs: [
        "Export my data, on your dashboard, downloads a file with your name, email address, the date you joined, your Profile details, and your Social Links. You can change your Profile details yourself at any time.",
        "Delete account, on your dashboard, takes your Published Profile offline at once, signs you out everywhere, and deletes your User, Profile, Social Links, and photos. Three things stay: your Slug, as a reserved word; Abuse Reports about your Profile, which keep its Slug; and content you added to the Portal, without your name attached.",
        `For anything else, or if you are an advisee who wants your request details corrected or removed, contact ${CONTACT}.`,
      ],
    },
    {
      heading: "Keeping it safe",
      paragraphs: [
        "All traffic is encrypted. Sign-in tokens are stored only in hashed form. Every request is checked so you can reach only your own data, and the database and storage are never exposed to the browser. No system is perfectly secure, so we cannot promise your data will never be exposed.",
      ],
    },
    {
      heading: "Changes to this policy",
      paragraphs: ["When this policy changes, we publish a new version with a new version number and date on this page."],
    },
    {
      heading: "Your rights and contact",
      paragraphs: [
        "We handle personal data under the Data Privacy Act of 2012 (Republic Act 10173) of the Philippines. You have the right to be informed about how we use your data, to see it, to correct it, to ask us to delete or block it, to object to its use, to get a copy of it, and to claim damages if it is misused. Write to the contact email below to use any of these rights. If we do not answer well, you can complain to the National Privacy Commission (privacy.gov.ph).",
        `Questions or requests about your data: ${CONTACT}.`,
      ],
    },
  ],
};
