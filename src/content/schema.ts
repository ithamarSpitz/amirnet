export type ContentItem = {
  id: string;
  version: number;
  familyId: string;
  senseIds: string[];
  evidenceType: "recall" | "comprehension";
  prompt: string;
  acceptedAnswers: string[];
  licence: { source: string; licence: string; attribution: string };
};

export type ContentPack = {
  packId: string;
  mandatorySenseIds: string[];
  items: ContentItem[];
};
