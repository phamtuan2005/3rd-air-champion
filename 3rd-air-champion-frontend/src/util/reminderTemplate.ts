import { DEFAULT_TEMPLATE } from "./reminderMessage";

// The message itself lives in reminderMessage.ts, shared with the backend.
export { DEFAULT_TEMPLATE, resolveTemplate, buildStayChain } from "./reminderMessage";

export const TEMPLATE_KEY = "reminderMessageTemplate";
// Set beside the template whenever it is saved through the Reminder Template
// modal, which has offered {{houseRules}} since the placeholder existed. A
// template with this mark and no placeholder had the rules taken OUT on
// purpose; one without it predates the placeholder (see resolveTemplate).
export const TEMPLATE_KNOWS_RULES_KEY = "reminderMessageTemplateKnowsRules";

/** The saved template, or the default, and whether it was saved knowing of {{houseRules}}. */
export const loadTemplate = (): { template: string; knowsRules: boolean } => {
  const saved = localStorage.getItem(TEMPLATE_KEY);
  return {
    template: saved || DEFAULT_TEMPLATE,
    // The default always knows: it carries the placeholder itself.
    knowsRules: !saved || localStorage.getItem(TEMPLATE_KNOWS_RULES_KEY) === "1",
  };
};

export const saveTemplate = (template: string) => {
  localStorage.setItem(TEMPLATE_KEY, template);
  localStorage.setItem(TEMPLATE_KNOWS_RULES_KEY, "1");
};
