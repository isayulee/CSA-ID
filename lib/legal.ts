export type LegalSection = { heading: string; paragraphs: string[]; items?: string[] };

export type LegalDocument = {
  title: string;
  version: string;
  effectiveDate: string;
  sections: LegalSection[];
};

/** The Terms version a User accepts before first publication (`profiles.terms_version`). */
export const TERMS_VERSION = "placeholder-2026-12-01";

export const PRIVACY_VERSION = "placeholder-2026-12-01";

const PLACEHOLDER_NOTICE = "Placeholder text. The site owner has not supplied the final wording yet. Nothing on this page is in force.";

export const TERMS: LegalDocument = {
  title: "Terms of Use",
  version: TERMS_VERSION,
  effectiveDate: "2026-12-01",
  sections: [
    { heading: "Draft notice", paragraphs: [PLACEHOLDER_NOTICE] },
    {
      heading: "Who may use this service",
      paragraphs: ["[Owner to write: who may sign in, the age requirement, and what a Published Profile is for.]"],
    },
    {
      heading: "What you must not do",
      paragraphs: ["[Owner to write the full wording.] You must not use a Profile, a Social Link, or any other part of the service for:"],
      items: [
        "Impersonation: pretending to be another person or organization.",
        "Malicious links: links to malware, phishing, or other harmful sites.",
        "Illegal material: content that is unlawful to publish or share.",
        "Harassment: threatening, bullying, or abusing anyone.",
        "Infringement: content that violates someone else's copyright, trademark, or other rights.",
      ],
    },
    {
      heading: "Reports, suspension, and removal",
      paragraphs: ["[Owner to write: how Abuse Reports are reviewed, and when a Profile may be suspended or its images removed.]"],
    },
    {
      heading: "Changes to these Terms",
      paragraphs: ["[Owner to write: how a new Terms version is announced and accepted.]"],
    },
    { heading: "Contact", paragraphs: ["[Owner to write: who to contact about these Terms.]"] },
  ],
};

export const PRIVACY: LegalDocument = {
  title: "Privacy Policy",
  version: PRIVACY_VERSION,
  effectiveDate: "2026-12-01",
  sections: [
    { heading: "Draft notice", paragraphs: [PLACEHOLDER_NOTICE] },
    {
      heading: "What we collect",
      paragraphs: ["[Owner to write: the Google account details kept at sign-in, Profile content, uploaded images, and Abuse Reports.]"],
    },
    { heading: "How we use it", paragraphs: ["[Owner to write: what each kind of data is used for and who can see it.]"] },
    { heading: "How long we keep it", paragraphs: ["[Owner to write: retention, account export, and account deletion.]"] },
    { heading: "Contact", paragraphs: ["[Owner to write: who to contact about privacy.]"] },
  ],
};
