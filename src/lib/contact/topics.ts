/** Contact topics (shared by the form and the server). */
export const CONTACT_TOPICS = {
  support: "Problem with the site or a character",
  report: "Report abuse",
  data: "Data request (access, correction, deletion)",
  accessibility: "Accessibility barrier",
  grievance: "Grievance",
} as const;
export type ContactTopic = keyof typeof CONTACT_TOPICS;
