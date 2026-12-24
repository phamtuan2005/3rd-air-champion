import { tidyAlias } from "../shared/generated/util/airbnbAlias";

/** A guest's first name for comparing: "Sam's group of 2", "Sam Lee" and "sam" are one. */
export const firstNameOf = (name: string) =>
  tidyAlias(name).split(/\s+/)[0].toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
